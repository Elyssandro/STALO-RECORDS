# STALO RECORDS — MUSIC IS ART!

Discoteca virtual 3D e 2D em estética Pop Art Neo-brutalista construída com React, TypeScript, Vite, Tailwind CSS, Three.js e Web Audio API.

## Funcionalidades Implementadas (Entrega Atual)

- **Identidade Visual Pop Art**: Paleta oficial (`#A2D9F7`, `#FF408F`, `#FFE34D`, `#111111`, `#FFFFFF`), texturas halftone, sombras sólidas deslocadas e alternância entre Modo Claro e Modo Escuro.
- **Loja 3D Interativa (`RecordStore3D`)**: Navegação por teclado (WASD / Setas), mouse, toque, joystick virtual mobile, colisões com estantes/paredes, teletransporte entre 7 setores, mapa interno, visão 1ª Pessoa / Geral, 4 perfis gráficos e vitrola ao vivo no balcão.
- **Ritual do Vinil (`VinylInspectorModal`)**: Seleção do disco na estante, giro 3D capa/contracapa, retirada animada do vinil da embalagem, escolha de faixa e envio direto à Vitrola 3D.
- **Vitrola Virtual 3D (`Turntable3DView`)**: Prato e braço articulado sincronizados ao estado real de reprodução, 5 cores personalizáveis, botões físicos clicáveis, equalizador Web Audio de 5 bandas, balanço estéreo, efeito de vinil analógico, crossfade, fila e visualizador FFT.
- **STALO LISTENING ROOM**: Iluminação e espectro FFT sincronizados às frequências reais do áudio com modos Relaxamento, Festa, Cinema, Tela Cheia e Economia de Bateria.
- **Modo 2D Completo & Upload Local**: Paridade total sem WebGL, busca tolerante a erros (Fuse.js), rádio por gênero/década, Disco Surpresa, favoritos, playlists, histórico, estatísticas, exportação JSON/CSV e importação local de MP3, WAV, M4A, AAC, OGG e FLAC com geração procedural de capas Pop Art.
- **PWA & Banco de Dados**: Manifest, ícones dedicados, prompt de instalação (desktop/Android + guia iOS Safari), Service Worker e migrations SQL completas (17 tabelas + RLS) em `supabase/migrations/001_initial_stalo_records.sql`.

## Pendente para a Fase 2

- Ativação das credenciais reais do **Supabase** e aplicação das migrations em produção.
- Configuração OAuth 2.0 real da **Google Drive API v3** para sincronização de pastas e streaming HTTP Range.
- Painel Administrativo multiusuário com autenticação e controle de licenças em banco hospedado.

## Desenvolvimento Local

```bash
npm install
npm run dev
npm run build
```
