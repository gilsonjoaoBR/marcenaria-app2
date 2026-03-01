# Build de Preview (APK)

## Pre-requisitos
- Conta Expo ativa.
- Login no Expo CLI (`npx eas login`).
- Projeto em `c:\dev\marcenaria-app2`.

## Passos
1. Instalar dependencias:
   - `npm install`
2. Fazer login na Expo:
   - `npx eas login`
3. Configurar projeto no EAS (primeira vez):
   - `npx eas build:configure`
4. Gerar APK de preview:
   - `npx eas build -p android --profile preview`

## Resultado
- O EAS retorna um link para baixar o APK e compartilhar com o cliente.

## Observacoes
- O perfil `preview` ja esta definido no arquivo `eas.json`.
- Para publicacao em loja futuramente, usar perfil `production`.
