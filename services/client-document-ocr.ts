import * as FileSystem from 'expo-file-system/legacy';
import * as ImageManipulator from 'expo-image-manipulator';

const BRAZIL_STATES = new Set([
  'AC',
  'AL',
  'AP',
  'AM',
  'BA',
  'CE',
  'DF',
  'ES',
  'GO',
  'MA',
  'MT',
  'MS',
  'MG',
  'PA',
  'PB',
  'PR',
  'PE',
  'PI',
  'RJ',
  'RN',
  'RS',
  'RO',
  'RR',
  'SC',
  'SP',
  'SE',
  'TO',
]);

export type OcrSuggestedField = {
  value: string;
  confidence: number;
};

export type ClientDocumentSuggestions = {
  fullName?: OcrSuggestedField;
  documentType?: OcrSuggestedField;
  documentNumber?: OcrSuggestedField;
  cpf?: OcrSuggestedField;
  birthDate?: OcrSuggestedField;
  issuer?: OcrSuggestedField;
  documentUf?: OcrSuggestedField;
  documentValidity?: OcrSuggestedField;
  ocrNotes?: OcrSuggestedField;
};

export type ClientDocumentOcrResult = {
  ok: boolean;
  rawText: string;
  provider: 'ocr_space' | 'none';
  error?: string;
};

const OCR_MAX_FILE_SIZE_BYTES = 1024 * 1024;
const OCR_TARGET_SIDE = 1400;

function normalizeSpaces(value: string) {
  return value.replace(/\s+/g, ' ').trim();
}

function normalizeForMatch(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();
}

async function readFileSizeAsync(uri: string) {
  const info = await FileSystem.getInfoAsync(uri);
  if (!info.exists) return null;
  const maybeSize = (info as { size?: number }).size;
  return maybeSize ?? null;
}

function formatCpf(cpfDigits: string) {
  if (cpfDigits.length !== 11) return cpfDigits;
  return `${cpfDigits.slice(0, 3)}.${cpfDigits.slice(3, 6)}.${cpfDigits.slice(6, 9)}-${cpfDigits.slice(9, 11)}`;
}

function toPtBrDate(candidate?: string) {
  if (!candidate) return undefined;
  const digits = candidate.replace(/\D/g, '');
  if (digits.length !== 8) return undefined;
  const day = Number(digits.slice(0, 2));
  const month = Number(digits.slice(2, 4));
  const year = Number(digits.slice(4, 8));
  if (!day || !month || !year) return undefined;
  if (day < 1 || day > 31 || month < 1 || month > 12 || year < 1900 || year > 2100) return undefined;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4, 8)}`;
}

async function ensureImageUnderLimitAsync(imageUri: string) {
  let currentUri = imageUri;
  let currentSize = await readFileSizeAsync(currentUri);
  if (currentSize == null) return imageUri;

  if (currentSize <= OCR_MAX_FILE_SIZE_BYTES) return currentUri;

  const qualities = [0.72, 0.6, 0.5, 0.4];
  const scales = [1, 0.9, 0.8, 0.7, 0.6];

  for (const scale of scales) {
    const target = Math.round(OCR_TARGET_SIDE * scale);
    for (const quality of qualities) {
      const manipulated = await ImageManipulator.manipulateAsync(
        currentUri,
        [{ resize: { width: target } }],
        { compress: quality, format: ImageManipulator.SaveFormat.JPEG }
      );
      currentUri = manipulated.uri;
      currentSize = await readFileSizeAsync(currentUri);
      if (currentSize != null && currentSize <= OCR_MAX_FILE_SIZE_BYTES) {
        return currentUri;
      }
    }
  }

  return currentUri;
}

export async function extractTextFromDocumentImageAsync(imageUri: string): Promise<ClientDocumentOcrResult> {
  const apiKey = process.env.EXPO_PUBLIC_OCR_SPACE_API_KEY;
  if (!apiKey) {
    return {
      ok: false,
      provider: 'none',
      rawText: '',
      error:
        'OCR externo nao configurado. Nome exato da variavel: `EXPO_PUBLIC_OCR_SPACE_API_KEY`.',
    };
  }

  try {
    const optimizedImageUri = await ensureImageUnderLimitAsync(imageUri);
    const optimizedSize = await readFileSizeAsync(optimizedImageUri);
    if (optimizedSize != null && optimizedSize > OCR_MAX_FILE_SIZE_BYTES) {
      return {
        ok: false,
        provider: 'ocr_space',
        rawText: '',
        error: 'Imagem ainda acima de 1MB. Tente aproximar o documento e evitar fotos em alta resolucao.',
      };
    }

    const formData = new FormData();
    formData.append('isOverlayRequired', 'false');
    formData.append('OCREngine', '2');
    formData.append('language', 'por');
    formData.append('scale', 'true');
    formData.append('isTable', 'false');
    formData.append('file', {
      uri: optimizedImageUri,
      type: 'image/jpeg',
      name: `document-${Date.now()}.jpg`,
    } as unknown as Blob);

    const response = await fetch('https://api.ocr.space/parse/image', {
      method: 'POST',
      headers: {
        apikey: apiKey,
      },
      body: formData,
    });

    if (!response.ok) {
      return {
        ok: false,
        provider: 'ocr_space',
        rawText: '',
        error: `Falha OCR HTTP ${response.status}`,
      };
    }

    const payload = (await response.json()) as {
      IsErroredOnProcessing?: boolean;
      ErrorMessage?: string[] | string;
      ParsedResults?: Array<{ ParsedText?: string }>;
    };

    if (payload.IsErroredOnProcessing) {
      const errorMessage = Array.isArray(payload.ErrorMessage)
        ? payload.ErrorMessage.join(' ')
        : payload.ErrorMessage || 'Falha ao processar OCR.';
      return {
        ok: false,
        provider: 'ocr_space',
        rawText: '',
        error: errorMessage,
      };
    }

    const rawText = normalizeSpaces(
      (payload.ParsedResults ?? [])
        .map((item) => item.ParsedText ?? '')
        .join(' ')
    );

    if (!rawText) {
      return {
        ok: false,
        provider: 'ocr_space',
        rawText: '',
        error: 'Nao foi possivel reconhecer texto no documento.',
      };
    }

    return {
      ok: true,
      provider: 'ocr_space',
      rawText,
    };
  } catch (error) {
    return {
      ok: false,
      provider: 'ocr_space',
      rawText: '',
      error: error instanceof Error ? error.message : 'Erro inesperado no OCR.',
    };
  }
}

export function parseClientDocumentText(rawText: string): ClientDocumentSuggestions {
  const cleanText = normalizeSpaces(rawText);
  if (!cleanText) return {};

  const uppercase = normalizeForMatch(cleanText);
  const rawLines = rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const linesNormalized = rawLines.map((line) => normalizeForMatch(line));
  const suggestions: ClientDocumentSuggestions = {};

  if (/\bCARTEIRA\s+NACIONAL\s+DE\s+HABILITACAO\b/.test(uppercase) || /\bCNH\b/.test(uppercase)) {
    suggestions.documentType = { value: 'CNH', confidence: 0.95 };
  } else if (/\bCARTEIRA\s+DE\s+IDENTIDADE\s+NACIONAL\b/.test(uppercase) || /\bCIN\b/.test(uppercase)) {
    suggestions.documentType = { value: 'CIN', confidence: 0.9 };
  } else if (/\bREGISTRO\s+GERAL\b/.test(uppercase) || /\bIDENTIDADE\b/.test(uppercase) || /\bRG\b/.test(uppercase)) {
    suggestions.documentType = { value: 'RG', confidence: 0.88 };
  } else if (/\bCPF\b/.test(uppercase)) {
    suggestions.documentType = { value: 'CPF', confidence: 0.88 };
  } else if (/\bOAB\b/.test(uppercase) || /\bCRM\b/.test(uppercase) || /\bCREA\b/.test(uppercase)) {
    suggestions.documentType = { value: 'Carteira profissional', confidence: 0.8 };
  }

  const cpfMatch =
    uppercase.match(/CPF[:\s]*([0-9]{3}\.?[0-9]{3}\.?[0-9]{3}-?[0-9]{2})/) ??
    uppercase.match(/\b([0-9]{3}\.?[0-9]{3}\.?[0-9]{3}-?[0-9]{2})\b/);
  if (cpfMatch?.[1]) {
    const cpfDigits = cpfMatch[1].replace(/\D/g, '');
    suggestions.cpf = { value: formatCpf(cpfDigits), confidence: 0.96 };
  }

  const birthMatch =
    uppercase.match(/NASC(?:IMENTO)?[:\s]*([0-3]?\d[\/.-][0-1]?\d[\/.-](?:19|20)\d{2})/) ??
    uppercase.match(/DATA\s+DE\s+NASC(?:IMENTO)?[:\s]*([0-3]?\d[\/.-][0-1]?\d[\/.-](?:19|20)\d{2})/) ??
    uppercase.match(/\b([0-3]?\d[\/.-][0-1]?\d[\/.-](?:19|20)\d{2})\b/);
  if (birthMatch?.[1]) {
    const birthDate = toPtBrDate(birthMatch[1]);
    if (birthDate) suggestions.birthDate = { value: birthDate, confidence: 0.78 };
  }

  const validityMatch =
    uppercase.match(/VALID(?:ADE)?[:\s]*([0-3]?\d[\/.-][0-1]?\d[\/.-](?:19|20)\d{2})/) ??
    uppercase.match(/VENC(?:IMENTO)?[:\s]*([0-3]?\d[\/.-][0-1]?\d[\/.-](?:19|20)\d{2})/);
  if (validityMatch?.[1]) {
    const validity = toPtBrDate(validityMatch[1]);
    if (validity) suggestions.documentValidity = { value: validity, confidence: 0.8 };
  }

  const issuerMatch = uppercase.match(/\b(SSP\/?[A-Z]{2}|DETRAN|POLICIA CIVIL|MINISTERIO DA JUSTICA|CONSELHO [A-Z ]+)\b/);
  if (issuerMatch?.[1]) {
    suggestions.issuer = { value: normalizeSpaces(issuerMatch[1]), confidence: 0.8 };
  }

  const ufFromIssuer = (issuerMatch?.[1]?.match(/[A-Z]{2}$/)?.[0] || '').toUpperCase();
  const genericUfMatch = uppercase.match(/\b(AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO)\b/);
  const ufCandidate = ufFromIssuer || genericUfMatch?.[1];
  if (ufCandidate && BRAZIL_STATES.has(ufCandidate)) {
    suggestions.documentUf = { value: ufCandidate, confidence: ufFromIssuer ? 0.85 : 0.65 };
  }

  const documentNumberMatch =
    uppercase.match(/(?:RG|IDENTIDADE|REGISTRO\s+GERAL|N[UUM]MERO\s+DO\s+DOCUMENTO|DOC(?:UMENTO)?)[\s:.-]*([A-Z0-9.-]{5,22})/) ??
    uppercase.match(/REGISTRO[\s:.-]*([A-Z0-9.-]{6,22})/) ??
    uppercase.match(/(?:N[O0]|N[UUM]MERO)[\s:.-]*([A-Z0-9.-]{6,22})/);
  if (documentNumberMatch?.[1]) {
    const value = normalizeSpaces(documentNumberMatch[1]).replace(/[^A-Z0-9.-]/g, '');
    if (value.length >= 5) {
      suggestions.documentNumber = { value, confidence: 0.78 };
    }
  }

  let nameCandidate: string | undefined;
  for (let i = 0; i < linesNormalized.length; i += 1) {
    if (/^NOME(?:\s+CIVIL)?[:\s]*$/.test(linesNormalized[i])) {
      const next = rawLines[i + 1];
      if (next && !/\d/.test(next)) {
        nameCandidate = next;
        break;
      }
      const inline = rawLines[i].split(':')[1]?.trim();
      if (inline && !/\d/.test(inline)) {
        nameCandidate = inline;
        break;
      }
    }
    const inlineName = linesNormalized[i].match(/NOME(?:\s+CIVIL)?[:\s]+(.{6,80})$/)?.[1];
    if (inlineName && !/\d/.test(inlineName)) {
      nameCandidate = normalizeSpaces(inlineName);
      break;
    }
  }
  if (!nameCandidate) {
    nameCandidate = rawLines.find((line) => {
      const upper = normalizeForMatch(line);
      if (upper.length < 8 || upper.length > 80) return false;
      if (/\d/.test(upper)) return false;
      if (
        /(REPUBLICA|FEDERATIVA|BRASIL|DOCUMENTO|IDENTIDADE|REGISTRO|NASCIMENTO|VALIDADE|ASSINATURA|FILIACAO|CPF|CARTEIRA|HABILITACAO|DETRAN|NATURALIDADE)/.test(
          upper
        )
      ) {
        return false;
      }
      const words = upper.split(/\s+/).filter(Boolean);
      return words.length >= 2;
    });
  }
  if (nameCandidate) {
    suggestions.fullName = { value: normalizeSpaces(nameCandidate), confidence: 0.74 };
  }

  suggestions.ocrNotes = {
    value: cleanText.slice(0, 280),
    confidence: 0.5,
  };

  return suggestions;
}
