# Marcenaria Pro

<p align="center">
  <img src="./assets/images/logo-marcenaria.png" alt="Logo Marcenaria Pro" width="180" />
</p>

Aplicativo de apoio à operação diária de uma marcenaria, desenvolvido para centralizar **clientes, agenda, projetos, orçamentos e estoque** em uma única interface.

[![Expo](https://img.shields.io/badge/Expo-54-000020?logo=expo&logoColor=white)](https://expo.dev/)
[![React Native](https://img.shields.io/badge/React%20Native-0.81-20232A?logo=react&logoColor=61DAFB)](https://reactnative.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Status](https://img.shields.io/badge/status-MVP%20funcional-success)](#status-do-projeto)

## Sobre o projeto

O **Marcenaria Pro** nasceu como uma solução para organizar atividades que normalmente ficam distribuídas entre agenda, anotações, planilhas e controles manuais.

O MVP concentra o fluxo operacional básico da marcenaria: o cliente pode ser cadastrado, uma visita pode ser agendada, o atendimento pode evoluir para orçamento e projeto, e os materiais utilizados podem ser controlados pelo estoque.

O projeto também funciona como estudo aplicado de desenvolvimento mobile multiplataforma, modelagem de fluxo de negócio e persistência local de dados.

## Funcionalidades

- **Dashboard** com indicadores principais da operação.
- **Clientes** com cadastro, edição e validações de dados.
- **Agenda de visitas** com criação de agendamentos.
- Bloqueio de agendamentos em **data ou horário já passado**.
- Controle do status do atendimento: **agendado, realizado ou cancelado**.
- Criação de **orçamento a partir do atendimento**, incluindo valor.
- Gestão de **projetos** com status e acompanhamento do funil de orçamento.
- **Estoque** com entradas, saídas e baixa de material por projeto.
- Persistência local para manter os dados após o fechamento do aplicativo.
- Restauração dos **dados de demonstração** para testes e apresentação do MVP.

## Fluxo principal

```text
Cliente
   ↓
Agendamento / Visita
   ↓
Orçamento
   ↓
Projeto
   ↓
Consumo de materiais / Estoque
```

A proposta é manter o fluxo de trabalho simples e permitir que as informações relacionadas ao cliente e ao serviço permaneçam conectadas ao longo do processo.

## Tecnologias

| Tecnologia | Utilização |
| --- | --- |
| React Native | Interface e desenvolvimento mobile multiplataforma |
| Expo | Ambiente de desenvolvimento, build e execução |
| TypeScript | Tipagem estática e manutenção do código |
| Expo Router | Roteamento baseado em arquivos |
| React Navigation | Estrutura de navegação |
| AsyncStorage | Persistência local de dados |
| ESLint | Padronização e análise estática do código |

Principais versões utilizadas no projeto:

```text
Expo          54
React         19.1
React Native  0.81
TypeScript    5.9
Expo Router   6
```

## Estrutura do projeto

```text
marcenaria-app2/
├── app/
│   ├── (tabs)/
│   │   ├── index.tsx       # Dashboard
│   │   ├── agenda.tsx      # Agenda e atendimentos
│   │   ├── clientes.tsx    # Cadastro e gestão de clientes
│   │   ├── projetos.tsx    # Projetos e funil de orçamento
│   │   └── estoque.tsx     # Controle de estoque
│   ├── estoque/            # Fluxos complementares do estoque
│   ├── meu-negocio.tsx     # Configurações/dados do negócio
│   └── suporte.tsx         # Área de suporte
├── components/             # Componentes reutilizáveis
├── constants/              # Constantes da aplicação
├── data/                   # Estruturas e dados utilizados pelo app
├── hooks/                  # Hooks reutilizáveis
├── docs/                   # Escopo, roteiro e documentação do MVP
├── assets/                 # Imagens e recursos visuais
├── app.json                # Configuração do Expo
└── package.json            # Dependências e scripts
```

## Como executar

### Pré-requisitos

- Node.js em versão compatível com o Expo SDK 54
- npm
- Expo Go, emulador Android/iOS ou navegador para desenvolvimento web

### Instalação

```bash
git clone https://github.com/gilsonjoaoBR/marcenaria-app2.git
cd marcenaria-app2
npm install
```

### Iniciar o ambiente de desenvolvimento

```bash
npm start
```

ou:

```bash
npx expo start
```

Atalhos disponíveis:

```bash
npm run android
npm run ios
npm run web
```

> A execução nativa no iOS requer o ambiente apropriado da Apple/macOS. O Expo Go também pode ser usado durante o desenvolvimento, conforme a compatibilidade das dependências utilizadas.

## Qualidade de código

Para executar a análise estática:

```bash
npm run lint
```

## Status do projeto

**MVP funcional em evolução.**

O foco atual está na operação local e individual da marcenaria. Os dados são persistidos no dispositivo e não dependem de um backend remoto para o fluxo básico.

### Fora do escopo do MVP atual

- autenticação e múltiplos usuários;
- sincronização em nuvem;
- emissão de orçamento em PDF;
- notificações push;
- módulo financeiro completo.

## Próximos passos

A evolução planejada considera:

1. autenticação e acesso por equipe;
2. banco de dados remoto;
3. sincronização com estratégia offline-first;
4. relatórios e exportação de dados;
5. evolução dos recursos de orçamento e gestão financeira.

## Documentação adicional

A pasta [`docs`](./docs) contém materiais utilizados na definição e apresentação do MVP, incluindo escopo, roteiro de demonstração e instruções de build.

## Autor

**Gilson João da Silva**  
Ciência da Computação | Desenvolvimento e Soluções Tecnológicas

- GitHub: [@gilsonjoaoBR](https://github.com/gilsonjoaoBR)
- LinkedIn: [Gilson João](https://www.linkedin.com/in/gilson-jo%C3%A3o-6b775474/)
- Acritech: [acritech.com.br](https://acritech.com.br)

---

> Projeto autoral em desenvolvimento e utilizado também como parte do portfólio técnico. Nenhuma licença open-source foi definida para este repositório até o momento.
