const express = require('express');
const sharp = require('sharp');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

const app = express();
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.static('public'));

// ============================================
// CONFIGURAÇÕES
// ============================================
const SUPABASE_URL = 'https://qiyagwoalmtenrucsiqj.supabase.co';
const SUPABASE_SERVICE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFpeWFnd29hbG10ZW5ydWNzaXFqIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc1NjQ4ODMyNCwiZXhwIjoyMDcyMDY0MzI0fQ.V-WSilW5ueKKqazrExS82_P5mkNQboGmcoc99MLxiq0';
const CONFIG_PATH = '/app/config/global-config.json';

if (!fs.existsSync('/app/config')) {
  fs.mkdirSync('/app/config', { recursive: true });
}

// ============================================
// CONFIGURAÇÃO PADRÃO
// ============================================
const DEFAULT_CONFIG = {
  dimensoes: { width: 1280, height: 1600 },
  grid: {
    frente: { x: 0, y: 0, w: 640, h: 704 },
    costas: { x: 640, y: 0, w: 640, h: 704 },
    lateral_esq: { x: 0, y: 704, w: 640, h: 704 },
    lateral_dir: { x: 640, y: 704, w: 640, h: 704 }
  },
  // Categorias de mockup
  categorias: {
    'm1': { id: 'm1', nome: 'Manga Curta', sufixo: '-m1' },
    'm2': { id: 'm2', nome: 'Manga Longa', sufixo: '-m2' },
    'm0': { id: 'm0', nome: 'Sem Manga', sufixo: '-m0' }
  },
  // Definições de posições (metadados)
  posicoes_definicoes: {
    peito_esquerdo: { label: 'Peito Esquerdo', group: 'Peito', tipo: 'global' },
    peito_direito: { label: 'Peito Direito', group: 'Peito', tipo: 'global' },
    peito_centro: { label: 'Peito Centro', group: 'Peito', tipo: 'global' },
    costas_grande: { label: 'Costas Grande', group: 'Costas', tipo: 'global' },
    costas_pequeno: { label: 'Costas Pequeno', group: 'Costas', tipo: 'global' },
    barriga: { label: 'Barriga', group: 'Outros', tipo: 'global' },
    manga_curta_esq: { label: 'Manga Curta Esq', group: 'Manga', tipo: 'categoria', categoria: 'm1' },
    manga_curta_dir: { label: 'Manga Curta Dir', group: 'Manga', tipo: 'categoria', categoria: 'm1' },
    manga_longa_esq: { label: 'Manga Longa Esq', group: 'Manga', tipo: 'categoria', categoria: 'm2' },
    manga_longa_dir: { label: 'Manga Longa Dir', group: 'Manga', tipo: 'categoria', categoria: 'm2' }
  },
  // Coordenadas das posições GLOBAIS (aplicadas a todos os mockups)
  posicoes_globais: {},
  // Coordenadas das posições por CATEGORIA
  posicoes_categoria: {}
};

let GLOBAL_CONFIG = null;

function loadConfig() {
  try {
    if (fs.existsSync(CONFIG_PATH)) {
      const saved = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
      
      // Migrar dados antigos se necessário
      let needsMigration = false;
      
      // Migrar mockups_exclusivos para posicoes_categoria (v3.1 -> v3.2)
      if (saved.mockups_exclusivos && !saved.posicoes_categoria) {
        console.log('Migrando mockups_exclusivos para posicoes_categoria...');
        saved.posicoes_categoria = {};
        needsMigration = true;
      }
      
      // Migrar posicoes_definicoes com tipo 'global: true/false' para 'tipo: global/categoria'
      if (saved.posicoes_definicoes) {
        for (const [posId, def] of Object.entries(saved.posicoes_definicoes)) {
          if (def.global !== undefined && def.tipo === undefined) {
            def.tipo = def.global ? 'global' : 'categoria';
            delete def.global;
            needsMigration = true;
          }
        }
      }
      
      // MIGRAÇÃO v3.3: Limpar posicoes_globais de metadados misturados
      if (saved.posicoes_globais) {
        for (const [posId, dados] of Object.entries(saved.posicoes_globais)) {
          // Remover campos de metadados que não deveriam estar aqui
          if (dados.label !== undefined) { delete dados.label; needsMigration = true; }
          if (dados.group !== undefined) { delete dados.group; needsMigration = true; }
          if (dados.tipos !== undefined) { delete dados.tipos; needsMigration = true; }
          if (dados.tipo !== undefined) { delete dados.tipo; needsMigration = true; }
          
          // Se ficou vazio (só tinha metadados), remover a posição
          const vistasValidas = Object.keys(dados).filter(k => 
            ['frente', 'costas', 'lateral_esq', 'lateral_dir'].includes(k) && dados[k]
          );
          if (vistasValidas.length === 0) {
            delete saved.posicoes_globais[posId];
            needsMigration = true;
          }
        }
      }
      
      // MIGRAÇÃO v3.3: Limpar estrutura mockups que pode estar causando conflitos
      // Remover entradas de mockups onde todas as posições estão desativadas
      if (saved.mockups) {
        for (const [mockupId, mockupData] of Object.entries(saved.mockups)) {
          if (mockupData.posicoes) {
            let temAlgoAtivo = false;
            for (const [posId, vistas] of Object.entries(mockupData.posicoes)) {
              if (vistas) {
                for (const [vista, config] of Object.entries(vistas)) {
                  if (config && config.visible === true) {
                    temAlgoAtivo = true;
                    break;
                  }
                }
              }
              if (temAlgoAtivo) break;
            }
            // Se não tem nada ativo, limpar essa entrada
            if (!temAlgoAtivo) {
              delete saved.mockups[mockupId];
              needsMigration = true;
            }
          }
        }
      }
      
      GLOBAL_CONFIG = {
        ...DEFAULT_CONFIG,
        ...saved,
        categorias: { ...DEFAULT_CONFIG.categorias, ...(saved.categorias || {}) },
        posicoes_definicoes: { ...DEFAULT_CONFIG.posicoes_definicoes, ...(saved.posicoes_definicoes || {}) },
        posicoes_globais: saved.posicoes_globais || {},
        posicoes_categoria: saved.posicoes_categoria || saved.mockups_exclusivos || {},
        mockups: saved.mockups || {}
      };
      
      if (needsMigration) {
        console.log('Migração v3.3 concluída, salvando config...');
        saveConfig();
      }
    } else {
      GLOBAL_CONFIG = JSON.parse(JSON.stringify(DEFAULT_CONFIG));
    }
    saveConfig();
  } catch (e) {
    console.error('Erro ao carregar config:', e);
    GLOBAL_CONFIG = JSON.parse(JSON.stringify(DEFAULT_CONFIG));
    saveConfig();
  }
}

function saveConfig() {
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(GLOBAL_CONFIG, null, 2));
}

loadConfig();

// ============================================
// HELPERS
// ============================================
function detectCategoria(filename) {
  const lower = filename.toLowerCase();
  
  // Verificar cada categoria configurada
  for (const [catId, cat] of Object.entries(GLOBAL_CONFIG.categorias)) {
    const sufixo = cat.sufixo.toLowerCase();
    // Verificar se o sufixo está no nome do arquivo (antes da extensão ou seguido de . ou -)
    const regex = new RegExp(sufixo.replace('-', '\\-') + '(\\.|\\-|$)', 'i');
    if (regex.test(lower)) {
      return catId;
    }
  }
  
  // Fallback: tentar detectar pelo padrão antigo
  if (/-m0[.-]/i.test(lower) || lower.endsWith('-m0.jpg') || lower.endsWith('-m0.png')) return 'm0';
  if (/-m2[.-]/i.test(lower) || lower.endsWith('-m2.jpg') || lower.endsWith('-m2.png')) return 'm2';
  if (/-m1[.-]/i.test(lower) || lower.endsWith('-m1.jpg') || lower.endsWith('-m1.png')) return 'm1';
  
  return 'm1'; // default
}

function getCategoriaNome(categoriaId) {
  const cat = GLOBAL_CONFIG.categorias[categoriaId];
  return cat ? cat.nome : categoriaId.toUpperCase();
}

// ============================================
// FUNÇÕES DE POSIÇÕES
// ============================================
function getPosicoesDisponiveis(categoriaId) {
  const posicoes = [];
  
  for (const [id, def] of Object.entries(GLOBAL_CONFIG.posicoes_definicoes)) {
    // Posições globais aparecem para todas as categorias
    if (def.tipo === 'global') {
      posicoes.push({
        id,
        label: def.label,
        group: def.group,
        tipo: 'global'
      });
    }
    // Posições de categoria só aparecem para a categoria correspondente
    else if (def.tipo === 'categoria' && def.categoria === categoriaId) {
      posicoes.push({
        id,
        label: def.label,
        group: def.group,
        tipo: 'categoria',
        categoria: def.categoria
      });
    }
  }
  
  return posicoes;
}

function getPosicoesConfiguradas(categoriaId, mockupId = null) {
  const resultado = {};
  const VISTAS_VALIDAS = ['frente', 'costas', 'lateral_esq', 'lateral_dir'];
  
  // 1. Adicionar posições GLOBAIS (só coordenadas, não metadados)
  for (const [posId, dados] of Object.entries(GLOBAL_CONFIG.posicoes_globais)) {
    const vistas = {};
    for (const vista of VISTAS_VALIDAS) {
      if (dados[vista] && typeof dados[vista] === 'object' && 'x' in dados[vista]) {
        vistas[vista] = JSON.parse(JSON.stringify(dados[vista]));
      }
    }
    if (Object.keys(vistas).length > 0) {
      resultado[posId] = vistas;
    }
  }
  
  // 2. Adicionar posições da CATEGORIA
  const categoriaPosicoes = GLOBAL_CONFIG.posicoes_categoria[categoriaId];
  if (categoriaPosicoes) {
    for (const [posId, dados] of Object.entries(categoriaPosicoes)) {
      const vistas = {};
      for (const vista of VISTAS_VALIDAS) {
        if (dados[vista] && typeof dados[vista] === 'object' && 'x' in dados[vista]) {
          vistas[vista] = JSON.parse(JSON.stringify(dados[vista]));
        }
      }
      if (Object.keys(vistas).length > 0) {
        resultado[posId] = vistas;
      }
    }
  }
  
  return resultado;
}

function temPosicaoConfigurada(categoriaId) {
  const posicoes = getPosicoesConfiguradas(categoriaId);
  return Object.keys(posicoes).length > 0;
}

// ============================================
// PROCESSAMENTO DE IMAGENS
// ============================================
const SIZE_MULTIPLIERS = { 1: 0.5, 2: 0.75, 3: 1.0, 4: 1.3, 5: 1.6 };

async function fetchImage(url) {
  if (url.startsWith('data:')) {
    const base64Data = url.split(',')[1];
    return Buffer.from(base64Data, 'base64');
  }
  const response = await fetch(url);
  if (!response.ok) throw new Error('Falha ao buscar imagem: ' + url);
  return Buffer.from(await response.arrayBuffer());
}

async function removeBackground(imageBuffer) {
  const { data, info } = await sharp(imageBuffer)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  
  const pixels = new Uint8Array(data);
  const width = info.width;
  const height = info.height;
  
  const borderColors = [];
  for (let i = 0; i < 15; i++) {
    for (let x = 0; x < width; x++) {
      let idx = (i * width + x) * 4;
      borderColors.push({ r: pixels[idx], g: pixels[idx+1], b: pixels[idx+2] });
      idx = ((height - 1 - i) * width + x) * 4;
      borderColors.push({ r: pixels[idx], g: pixels[idx+1], b: pixels[idx+2] });
    }
    for (let y = 0; y < height; y++) {
      let idx = (y * width + i) * 4;
      borderColors.push({ r: pixels[idx], g: pixels[idx+1], b: pixels[idx+2] });
      idx = (y * width + width - 1 - i) * 4;
      borderColors.push({ r: pixels[idx], g: pixels[idx+1], b: pixels[idx+2] });
    }
  }
  
  const grayBuckets = {};
  borderColors.forEach(c => {
    const isGray = Math.abs(c.r - c.g) < 25 && Math.abs(c.g - c.b) < 25;
    if (isGray && c.r > 80) {
      const bucket = Math.round(c.r / 15) * 15;
      grayBuckets[bucket] = (grayBuckets[bucket] || 0) + 1;
    }
  });
  
  const sortedBuckets = Object.entries(grayBuckets)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(e => parseInt(e[0]));
  
  const hasCheckerboard = sortedBuckets.length >= 2;
  
  for (let i = 0; i < pixels.length; i += 4) {
    const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2], a = pixels[i + 3];
    if (a === 0) continue;
    
    if (r >= 250 && g >= 250 && b >= 250) {
      pixels[i + 3] = 0;
      continue;
    }
    
    if (hasCheckerboard) {
      const isGray = Math.abs(r - g) < 25 && Math.abs(g - b) < 25;
      if (isGray) {
        const bucket = Math.round(r / 15) * 15;
        const isBackgroundGray = sortedBuckets.some(bg => Math.abs(bucket - bg) <= 20);
        if (isBackgroundGray) {
          pixels[i + 3] = 0;
          continue;
        }
      }
    }
    
    if (r >= 240 && g >= 240 && b >= 240 && Math.abs(r-g) < 10 && Math.abs(g-b) < 10) {
      pixels[i + 3] = 0;
    }
  }
  
  return sharp(Buffer.from(pixels), { raw: { width, height, channels: 4 } }).png().toBuffer();
}

async function transformLogo(logoBuffer, size, rotation, skewX, skewY) {
  if (size <= 0) return null;
  let pipeline = sharp(logoBuffer).resize(size, size, { fit: 'inside', withoutEnlargement: false });
  
  if (skewX !== 0 || skewY !== 0) {
    pipeline = pipeline.affine(
      [1, Math.tan(skewX * Math.PI / 180), Math.tan(skewY * Math.PI / 180), 1],
      { background: { r: 0, g: 0, b: 0, alpha: 0 } }
    );
  }
  if (rotation !== 0) {
    pipeline = pipeline.rotate(rotation, { background: { r: 0, g: 0, b: 0, alpha: 0 } });
  }
  return pipeline.png().toBuffer();
}

async function composeLogo(mockupBuffer, logoClean, position, gridOffset, sizeMultiplier) {
  const finalSize = Math.round(position.size * sizeMultiplier);
  if (finalSize <= 0) return mockupBuffer;
  
  const logoProcessed = await transformLogo(
    logoClean, finalSize, 
    position.rotation || 0, 
    position.skewX || 0, 
    position.skewY || 0
  );
  if (!logoProcessed) return mockupBuffer;
  
  const logoMeta = await sharp(logoProcessed).metadata();
  const left = gridOffset.x + position.x - Math.round((logoMeta.width || finalSize) / 2);
  const top = gridOffset.y + position.y - Math.round((logoMeta.height || finalSize) / 2);
  
  return sharp(mockupBuffer)
    .composite([{ input: logoProcessed, left: Math.max(0, left), top: Math.max(0, top), blend: 'over' }])
    .png()
    .toBuffer();
}

async function composeText(mockupBuffer, text, position, gridOffset, color, fontSize) {
  const escapedText = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const textWidth = Math.ceil(text.length * fontSize * 0.7);
  const textHeight = Math.ceil(fontSize * 1.5);
  
  const r = parseInt(color.slice(1, 3), 16);
  const g = parseInt(color.slice(3, 5), 16);
  const b = parseInt(color.slice(5, 7), 16);
  
  const svgText = `<svg width="${textWidth}" height="${textHeight}">
    <text x="0" y="${fontSize}" font-family="Arial, sans-serif" font-size="${fontSize}px" 
          font-weight="bold" fill="rgb(${r},${g},${b})" fill-opacity="0.85">${escapedText}</text>
  </svg>`;
  
  let textBuffer = await sharp(Buffer.from(svgText)).png().toBuffer();
  
  const rotation = position.rotation || 0;
  const skewX = position.skewX || 0;
  const skewY = position.skewY || 0;
  
  if (rotation !== 0 || skewX !== 0 || skewY !== 0) {
    let pipeline = sharp(textBuffer);
    if (skewX !== 0 || skewY !== 0) {
      pipeline = pipeline.affine(
        [1, Math.tan(skewX * Math.PI / 180), Math.tan(skewY * Math.PI / 180), 1],
        { background: { r: 0, g: 0, b: 0, alpha: 0 } }
      );
    }
    if (rotation !== 0) {
      pipeline = pipeline.rotate(rotation, { background: { r: 0, g: 0, b: 0, alpha: 0 } });
    }
    textBuffer = await pipeline.png().toBuffer();
  }
  
  const textMeta = await sharp(textBuffer).metadata();
  const left = gridOffset.x + position.x - Math.round((textMeta.width || textWidth) / 2);
  const top = gridOffset.y + position.y - Math.round((textMeta.height || textHeight) / 2);
  
  return sharp(mockupBuffer)
    .composite([{ input: textBuffer, left: Math.max(0, left), top: Math.max(0, top), blend: 'over' }])
    .png()
    .toBuffer();
}

async function processComposition(request) {
  const [mockupBuffer, logoBuffer] = await Promise.all([
    fetchImage(request.mockup_url),
    fetchImage(request.logo_url)
  ]);
  
  const logoClean = await removeBackground(logoBuffer);
  let result = mockupBuffer;
  const cfg = request.config;
  const categoriaId = request.categoria || 'm1';
  const { grid } = GLOBAL_CONFIG;
  
  // Buscar posições configuradas para esta categoria
  const posicoesMockup = getPosicoesConfiguradas(categoriaId);

  // Logo peito
  if (cfg.logo_peito && cfg.logo_peito.enabled) {
    const posKey = 'peito_' + cfg.logo_peito.posicao;
    const positions = posicoesMockup[posKey];
    const mult = SIZE_MULTIPLIERS[cfg.logo_peito.tamanho] || 1;
    if (positions) {
      for (const [vista, pos] of Object.entries(positions)) {
        if (pos && pos.visible) {
          result = await composeLogo(result, logoClean, pos, grid[vista], mult);
        }
      }
    }
  }

  // Logo costas
  if (cfg.logo_costas && cfg.logo_costas.enabled) {
    const posKey = 'costas_' + cfg.logo_costas.posicao;
    const positions = posicoesMockup[posKey];
    const mult = SIZE_MULTIPLIERS[cfg.logo_costas.tamanho] || 1;
    if (positions) {
      for (const [vista, pos] of Object.entries(positions)) {
        if (pos && pos.visible) {
          result = await composeLogo(result, logoClean, pos, grid[vista], mult);
        }
      }
    }
  }

  // Logo barriga
  if (cfg.logo_barriga && cfg.logo_barriga.enabled) {
    const positions = posicoesMockup.barriga;
    const mult = SIZE_MULTIPLIERS[cfg.logo_barriga.tamanho] || 1;
    if (positions) {
      for (const [vista, pos] of Object.entries(positions)) {
        if (pos && pos.visible) {
          result = await composeLogo(result, logoClean, pos, grid[vista], mult);
        }
      }
    }
  }

  // Texto manga
  if (cfg.texto_manga && cfg.texto_manga.enabled && cfg.texto_manga.texto) {
    const color = cfg.texto_manga.cor || "#FFFFFF";
    
    // Procurar posições de manga para esta categoria
    for (const [posId, positions] of Object.entries(posicoesMockup)) {
      if (posId.includes('manga') && positions) {
        for (const [vista, pos] of Object.entries(positions)) {
          if (pos && pos.visible) {
            result = await composeText(result, cfg.texto_manga.texto, pos, grid[vista], color, 18);
          }
        }
      }
    }
  }

  return result;
}

// ============================================
// ENDPOINTS - PÚBLICOS
// ============================================
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.get('/health', (req, res) => {
  res.json({ status: 'ok', version: '3.3.0', timestamp: new Date().toISOString() });
});

app.get('/api/mockups', async (req, res) => {
  try {
    const response = await fetch(SUPABASE_URL + '/storage/v1/object/list/mockups-base', {
      method: 'POST',
      headers: {
        'Authorization': 'Bearer ' + SUPABASE_SERVICE_KEY,
        'apikey': SUPABASE_SERVICE_KEY,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ prefix: '', limit: 100, offset: 0, sortBy: { column: 'name', order: 'asc' } })
    });
    
    const data = await response.json();
    if (!Array.isArray(data)) {
      return res.status(500).json({ error: 'Falha ao listar mockups' });
    }
    
    const mockups = data
      .filter(f => f.name && /\.(jpeg|jpg|png)$/i.test(f.name))
      .map(f => {
        const id = f.name.replace(/\.(jpeg|jpg|png)$/i, '');
        const categoria = detectCategoria(f.name);
        return {
          id,
          filename: f.name,
          url: SUPABASE_URL + '/storage/v1/object/public/mockups-base/' + f.name,
          categoria,
          categoriaNome: getCategoriaNome(categoria),
          configurado: temPosicaoConfigurada(categoria)
        };
      });
    
    res.json(mockups);
  } catch (error) {
    console.error('Erro ao listar mockups:', error);
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/compose', async (req, res) => {
  try {
    const request = req.body;
    
    if (!request.mockup_url || !request.logo_url) {
      return res.status(400).json({ error: 'mockup_url e logo_url são obrigatórios' });
    }
    
    const startTime = Date.now();
    const resultBuffer = await processComposition(request);
    const processingTime = Date.now() - startTime;
    
    res.json({
      success: true,
      processing_time_ms: processingTime,
      image_base64: resultBuffer.toString('base64')
    });
  } catch (error) {
    console.error('Erro ao compor mockup:', error);
    res.status(500).json({ error: error.message });
  }
});

// ============================================
// ENDPOINTS - ADMIN - CATEGORIAS
// ============================================
app.get('/admin', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

app.get('/api/config', (req, res) => {
  res.json(GLOBAL_CONFIG);
});

// Listar categorias
app.get('/api/categorias', (req, res) => {
  const categorias = Object.values(GLOBAL_CONFIG.categorias).map(cat => ({
    id: cat.id,
    nome: cat.nome,
    sufixo: cat.sufixo
  }));
  res.json(categorias);
});

// Criar categoria
app.post('/api/categoria', (req, res) => {
  try {
    const { id, nome, sufixo } = req.body;
    
    if (!id || !nome || !sufixo) {
      return res.status(400).json({ error: 'id, nome e sufixo são obrigatórios' });
    }
    
    if (GLOBAL_CONFIG.categorias[id]) {
      return res.status(400).json({ error: 'Categoria já existe' });
    }
    
    GLOBAL_CONFIG.categorias[id] = { id, nome, sufixo };
    saveConfig();
    
    res.json({ success: true, categoria: GLOBAL_CONFIG.categorias[id] });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Editar categoria
app.put('/api/categoria/:id', (req, res) => {
  try {
    const catId = req.params.id;
    const { nome, sufixo } = req.body;
    
    if (!GLOBAL_CONFIG.categorias[catId]) {
      return res.status(404).json({ error: 'Categoria não encontrada' });
    }
    
    if (nome) GLOBAL_CONFIG.categorias[catId].nome = nome;
    if (sufixo) GLOBAL_CONFIG.categorias[catId].sufixo = sufixo;
    saveConfig();
    
    res.json({ success: true, categoria: GLOBAL_CONFIG.categorias[catId] });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Deletar categoria
app.delete('/api/categoria/:id', (req, res) => {
  try {
    const catId = req.params.id;
    
    if (!GLOBAL_CONFIG.categorias[catId]) {
      return res.status(404).json({ error: 'Categoria não encontrada' });
    }
    
    delete GLOBAL_CONFIG.categorias[catId];
    
    // Remover posições da categoria
    delete GLOBAL_CONFIG.posicoes_categoria[catId];
    
    // Remover definições de posições desta categoria
    for (const [posId, def] of Object.entries(GLOBAL_CONFIG.posicoes_definicoes)) {
      if (def.tipo === 'categoria' && def.categoria === catId) {
        delete GLOBAL_CONFIG.posicoes_definicoes[posId];
      }
    }
    
    saveConfig();
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ============================================
// ENDPOINTS - ADMIN - POSIÇÕES
// ============================================

// Lista posições disponíveis para uma categoria
app.get('/api/posicoes', (req, res) => {
  const categoriaId = req.query.categoria || 'm1';
  const posicoes = getPosicoesDisponiveis(categoriaId);
  res.json(posicoes);
});

// Retorna posições configuradas para uma categoria
app.get('/api/categoria/:catId/config', (req, res) => {
  const categoriaId = req.params.catId;
  const posicoes = getPosicoesConfiguradas(categoriaId);
  res.json({ posicoes });
});

// Salvar posição
app.post('/api/categoria/:catId/posicao', (req, res) => {
  try {
    const categoriaId = req.params.catId;
    const { posicao, vista, x, y, size, rotation, skewX, skewY, visible } = req.body;
    
    // Verificar se a posição é global ou de categoria
    const def = GLOBAL_CONFIG.posicoes_definicoes[posicao];
    const isGlobal = def ? (def.tipo === 'global') : false;
    
    const posData = {
      x: x !== undefined ? x : 0,
      y: y !== undefined ? y : 0,
      size: size !== undefined ? size : 70,
      rotation: rotation !== undefined ? rotation : 0,
      skewX: skewX !== undefined ? skewX : 0,
      skewY: skewY !== undefined ? skewY : 0,
      visible: visible !== undefined ? visible : true
    };
    
    if (isGlobal) {
      // Salvar em posições globais
      if (!GLOBAL_CONFIG.posicoes_globais[posicao]) {
        GLOBAL_CONFIG.posicoes_globais[posicao] = {
          frente: null, costas: null, lateral_esq: null, lateral_dir: null
        };
      }
      GLOBAL_CONFIG.posicoes_globais[posicao][vista] = posData;
    } else {
      // Salvar em posições da categoria
      if (!GLOBAL_CONFIG.posicoes_categoria[categoriaId]) {
        GLOBAL_CONFIG.posicoes_categoria[categoriaId] = {};
      }
      if (!GLOBAL_CONFIG.posicoes_categoria[categoriaId][posicao]) {
        GLOBAL_CONFIG.posicoes_categoria[categoriaId][posicao] = {
          frente: null, costas: null, lateral_esq: null, lateral_dir: null
        };
      }
      GLOBAL_CONFIG.posicoes_categoria[categoriaId][posicao][vista] = posData;
    }
    
    saveConfig();
    res.json({ success: true, global: isGlobal });
  } catch (error) {
    console.error('Erro ao salvar posição:', error);
    res.status(500).json({ error: error.message });
  }
});

// Remover posição de uma vista
app.post('/api/categoria/:catId/posicao/remover', (req, res) => {
  try {
    const categoriaId = req.params.catId;
    const { posicao, vista } = req.body;
    
    const def = GLOBAL_CONFIG.posicoes_definicoes[posicao];
    const isGlobal = def ? (def.tipo === 'global') : false;
    
    if (isGlobal) {
      if (GLOBAL_CONFIG.posicoes_globais[posicao]) {
        GLOBAL_CONFIG.posicoes_globais[posicao][vista] = null;
      }
    } else {
      if (GLOBAL_CONFIG.posicoes_categoria[categoriaId] && 
          GLOBAL_CONFIG.posicoes_categoria[categoriaId][posicao]) {
        GLOBAL_CONFIG.posicoes_categoria[categoriaId][posicao][vista] = null;
      }
    }
    
    saveConfig();
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Criar nova posição
app.post('/api/posicao/criar', (req, res) => {
  try {
    const { id, label, group, tipo, categoria } = req.body;
    
    if (!id || !label) {
      return res.status(400).json({ error: 'id e label são obrigatórios' });
    }
    
    if (GLOBAL_CONFIG.posicoes_definicoes[id]) {
      return res.status(400).json({ error: 'Posição já existe' });
    }
    
    // Criar definição
    const posDefinicao = {
      label,
      group: group || 'Outros',
      tipo: tipo || 'global'
    };
    
    if (tipo === 'categoria' && categoria) {
      posDefinicao.categoria = categoria;
    }
    
    GLOBAL_CONFIG.posicoes_definicoes[id] = posDefinicao;
    saveConfig();
    
    res.json({ success: true, id });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Preview - recebe lista de posições ativas para aplicar
app.post('/api/categoria/:catId/preview', async (req, res) => {
  try {
    const categoriaId = req.params.catId;
    const { mockup_url, logo_url, mockup_id, posicoes_ativas } = req.body;
    
    const [mockupBuffer, logoBuffer] = await Promise.all([
      fetchImage(mockup_url),
      fetchImage(logo_url)
    ]);
    
    const logoClean = await removeBackground(logoBuffer);
    let result = mockupBuffer;
    const { grid } = GLOBAL_CONFIG;
    
    // Buscar todas as posições configuradas
    const todasPosicoes = getPosicoesConfiguradas(categoriaId, mockup_id);
    
    // Se foi passada lista de posições ativas, filtrar
    // Se não foi passada, usar todas (compatibilidade)
    for (const [posName, vistas] of Object.entries(todasPosicoes)) {
      // Verificar se essa posição está na lista de ativas (se fornecida)
      if (posicoes_ativas && !posicoes_ativas.includes(posName)) {
        continue; // Pular posições não ativas
      }
      
      if (!vistas) continue;
      for (const [vista, pos] of Object.entries(vistas)) {
        if (pos && pos.visible) {
          result = await composeLogo(result, logoClean, pos, grid[vista], 1.0);
        }
      }
    }
    
    res.json({ success: true, image_base64: result.toString('base64') });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/config/export', (req, res) => {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Content-Disposition', 'attachment; filename=mockup-config.json');
  res.send(JSON.stringify(GLOBAL_CONFIG, null, 2));
});

app.post('/api/config/reset', (req, res) => {
  GLOBAL_CONFIG = JSON.parse(JSON.stringify(DEFAULT_CONFIG));
  saveConfig();
  res.json({ success: true });
});

// ============================================
// INICIAR SERVIDOR
// ============================================
const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`
╔═══════════════════════════════════════════════════════════╗
║           MOCKUP COMPOSER API v3.3.0                      ║
╠═══════════════════════════════════════════════════════════╣
║  🌐 Cliente:  http://localhost:${PORT}/                      ║
║  ⚙️  Admin:    http://localhost:${PORT}/admin                ║
║  📡 API:      http://localhost:${PORT}/api/                  ║
║  📁 Categorias configuráveis com sufixos personalizados   ║
║  🔧 Correção: posições por mockup funcionando             ║
╚═══════════════════════════════════════════════════════════╝
  `);
});
