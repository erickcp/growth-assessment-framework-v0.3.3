let currentConfig = null, lastResult = null;

/* ===== YAML Loading ===== */
async function loadYamlConfig(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error('No se pudo cargar ' + path);
  return jsyaml.load(await response.text());
}

function parseYamlText(text) {
  return jsyaml.load(text);
}

async function loadSelectedConfig() {
  try {
    currentConfig = await loadYamlConfig(document.getElementById('configSelector').value);
    document.getElementById('configStatus').innerText = 'Cargado: ' + (currentConfig.metadata?.name || 'config');
    renderAssessment(currentConfig);
  } catch (e) {
    document.getElementById('configStatus').innerText = e.message;
  }
}

async function loadCustomConfig() {
  const file = document.getElementById('customYaml').files[0];
  if (!file) return alert('Selecciona YAML');
  currentConfig = parseYamlText(await file.text());
  renderAssessment(currentConfig);
}

/* ===== Render Assessment Form ===== */
function renderAssessment(config) {
  const dims = config.scoring.dimensions;
  const levels = config.levels || [];
  const leaderWeight = config.leader_assessment?.weight_on_final_score ?? 20;

  const levelOptions = levels.map(l => `<option>${l.id} - ${l.title}</option>`).join('');

  const dimensionSliders = Object.entries(dims).map(([key, dim]) => `
    <div class="dim">
      <div class="dim-header">
        <strong>${dim.label}</strong>
        <span class="pill">${dim.weight}%</span>
      </div>
      <div class="dim-sliders">
        <div class="slider-group">
          <span class="slider-label self-label">Self</span>
          <div class="slider-row">
            <input type="range" min="1" max="5" step=".5" value="3" id="self_${key}" class="score">
            <span class="bubble self" id="self_${key}_value">3.0</span>
          </div>
        </div>
        <div class="slider-group">
          <span class="slider-label leader-label">Leader</span>
          <div class="slider-row">
            <input type="range" min="1" max="5" step=".5" value="3" id="leader_${key}" class="score">
            <span class="bubble" id="leader_${key}_value">3.0</span>
          </div>
        </div>
      </div>
      <div class="dim-description">${dim.description || ''}</div>
    </div>
  `).join('');

  const gateRows = (config.gates || []).map(g => `
    <tr>
      <td>${g.label}</td>
      <td style="text-align:center;width:50px;">
        <input type="checkbox" class="gate" data-required="${g.required === true}" checked>
      </td>
    </tr>
  `).join('');

  document.getElementById('app').innerHTML = `
    <h2>${config.metadata.name}</h2>
    <p class="mini">${config.metadata.description || ''}</p>

    <div class="row">
      <div>
        <label for="employeeName">Persona</label>
        <input id="employeeName">
      </div>
      <div>
        <label for="currentLevel">Nivel actual</label>
        <select id="currentLevel">${levelOptions}</select>
      </div>
      <div>
        <label for="targetLevel">Nivel objetivo</label>
        <select id="targetLevel">${levelOptions}</select>
      </div>
    </div>

    <div class="row" style="grid-template-columns: 1fr 1fr;">
      <div>
        <label for="leaderName">Evaluador/Líder</label>
        <input id="leaderName">
      </div>
      <div>
        <label>Leader weight</label>
        <input disabled value="${leaderWeight}%">
      </div>
    </div>

    <h3>Self vs Leader por dimensión</h3>
    ${dimensionSliders}

    <h3>Criterio líder + 1:1</h3>
    <div class="dim-leader">
      <div class="dim-header">
        <strong>Leader Score</strong>
        <span class="pill">${leaderWeight}% final</span>
      </div>
      <div class="slider-group">
        <div class="slider-row">
          <input type="range" min="1" max="5" step=".5" value="3" id="leaderScore" class="score">
          <span class="bubble" id="leaderScore_value">3.0</span>
        </div>
      </div>
    </div>

    <h3>Gates</h3>
    <table class="gates-table">${gateRows}</table>

    <h3>Evidencia</h3>
    <div class="row">
      <div>
        <label for="feedback">1:1 / feedback</label>
        <textarea id="feedback"></textarea>
      </div>
      <div>
        <label for="evidence">Técnica</label>
        <textarea id="evidence"></textarea>
      </div>
      <div>
        <label for="actionPlan">Brechas / acción</label>
        <textarea id="actionPlan"></textarea>
      </div>
    </div>
  `;

  // Attach slider event listeners
  document.querySelectorAll('.score').forEach(input => {
    input.addEventListener('input', () => {
      const label = document.getElementById(input.id + '_value');
      if (label) label.innerText = Number(input.value).toFixed(1);
      evaluateAssessment(false);
    });
  });

  renderKB(config);
  evaluateAssessment(false);
}

/* ===== Scoring Functions ===== */
function growth(scores, dims) {
  return Object.entries(dims).reduce((acc, [key, dim]) => {
    return acc + (scores[key] || 0) * (dim.weight / 100);
  }, 0);
}

function finalScore(gs, ls, lw) {
  return gs * ((100 - lw) / 100) + ls * (lw / 100);
}

function gatesOk() {
  return [...document.querySelectorAll('.gate')].every(g => {
    return g.checked || g.dataset.required !== 'true';
  });
}

function reco(score, gates, promo) {
  const ps = promo?.promotion_score || 3.8;
  const ms = promo?.minimum_score || 3.5;

  if (score >= ps && gates)
    return ['Promover / iniciar proceso formal', 'promote', 'Se recomienda iniciar proceso formal.'];
  if (score >= ms && gates)
    return ['Candidato con plan de cierre', 'hold', 'Definir plan 60-90 días.'];
  if (score >= ms && !gates)
    return ['Requiere calibración / gates incompletos', 'risk', 'Faltan gates/evidencia.'];
  return ['No promover aún', 'risk', 'Trabajar brechas observables.'];
}

/* ===== Evaluate & Update UI ===== */
function evaluateAssessment(updateSummary = true) {
  if (!currentConfig) return;

  const dims = currentConfig.scoring.dimensions;
  const selfScores = {};
  const leaderScores = {};

  Object.keys(dims).forEach(key => {
    selfScores[key] = Number(document.getElementById('self_' + key)?.value || 0);
    leaderScores[key] = Number(document.getElementById('leader_' + key)?.value || 0);
  });

  const ls = Number(document.getElementById('leaderScore')?.value || 0);
  const lw = currentConfig.leader_assessment?.weight_on_final_score ?? 20;
  const gs = growth(leaderScores, dims);
  const fs = finalScore(gs, ls, lw);
  const ok = gatesOk();
  const [recoLabel, recoClass, recoText] = reco(fs, ok, currentConfig.promotion);

  document.getElementById('finalScore').innerText = fs.toFixed(2);

  const decisionEl = document.getElementById('decision');
  decisionEl.innerText = recoLabel;
  decisionEl.className = recoClass;

  document.getElementById('decisionText').innerText = recoText;

  const gaps = Object.keys(dims).map(key => ({
    label: dims[key].label,
    self: selfScores[key],
    leader: leaderScores[key],
    gap: leaderScores[key] - selfScores[key]
  }));

  renderGaps(gaps);
  drawRadar(
    Object.values(dims).map(d => d.label),
    Object.keys(dims).map(k => selfScores[k]),
    Object.keys(dims).map(k => leaderScores[k])
  );

  lastResult = {
    metadata: {
      config_name: currentConfig.metadata.name,
      config_version: currentConfig.metadata.version,
      evaluated_at: new Date().toISOString()
    },
    employee: document.getElementById('employeeName')?.value || '',
    evaluator: document.getElementById('leaderName')?.value || '',
    current_level: document.getElementById('currentLevel')?.value || '',
    target_level: document.getElementById('targetLevel')?.value || '',
    self_scores: selfScores,
    leader_dimension_scores: leaderScores,
    growth_score: +gs.toFixed(2),
    leader_score: +ls.toFixed(2),
    final_score: +fs.toFixed(2),
    gates_ok: ok,
    gap_analysis: gaps,
    recommendation: recoLabel
  };

  if (updateSummary) {
    document.getElementById('summary').value = summary(lastResult);
  }
}

/* ===== Gap Analysis Table ===== */
function renderGaps(gaps) {
  document.getElementById('gapTable').innerHTML = `
    <table>
      <tr>
        <th>Dimensión</th>
        <th>Self</th>
        <th>Leader</th>
        <th>Gap</th>
      </tr>
      ${gaps.map(g => `
        <tr>
          <td>${g.label}</td>
          <td>${g.self.toFixed(1)}</td>
          <td>${g.leader.toFixed(1)}</td>
          <td>${g.gap > 0 ? '+' : ''}${g.gap.toFixed(1)}</td>
        </tr>
      `).join('')}
    </table>
  `;
}

/* ===== Knowledge Base ===== */
function renderKB(config) {
  const kb = config.knowledge_base?.dimensions;
  const el = document.getElementById('knowledgeBase');

  if (!kb) {
    el.innerHTML = 'Sin knowledge base.';
    return;
  }

  el.innerHTML = Object.entries(kb).map(([key, dim]) => `
    <div class="kbItem">
      <strong>${dim.label}</strong>
      <span class="pill">${dim.weight}%</span>
      <p>${dim.description}</p>
      ${(dim.mapped_items || []).map(item => `
        <div style="margin-left:10px">
          ${item.critical ? '<span class="critical">★</span>' : '•'}
          <b>${item.metric}</b>
          <div>${item.description}</div>
          <div><i>Racional:</i> ${item.rationale}</div>
        </div>
      `).join('')}
    </div>
  `).join('');
}

/* ===== Summary for Confluence ===== */
function summary(result) {
  const gapRows = result.gap_analysis.map(g =>
    `| ${g.label} | ${g.self.toFixed(1)} | ${g.leader.toFixed(1)} | ${g.gap > 0 ? '+' : ''}${g.gap.toFixed(1)} |`
  ).join('\n');

  return `# Growth Assessment Result

**Profesional:** ${result.employee}
**Evaluador:** ${result.evaluator}
**Config:** ${result.metadata.config_name}
**Nivel actual:** ${result.current_level}
**Nivel objetivo:** ${result.target_level}

## Resultado

**Growth Score:** ${result.growth_score}
**Leader Score:** ${result.leader_score}
**Final Score:** ${result.final_score}
**Gates OK:** ${result.gates_ok ? 'Sí' : 'No'}
**Recomendación:** ${result.recommendation}

## Gap Analysis
| Dimensión | Self | Leader | Gap |
|---|---:|---:|---:|
${gapRows}`;
}

/* ===== Export & Copy ===== */
function downloadJSON() {
  evaluateAssessment();
  const blob = new Blob([JSON.stringify(lastResult, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'growth-assessment.json';
  anchor.click();
  URL.revokeObjectURL(url);
}

async function copySummary() {
  evaluateAssessment();
  await navigator.clipboard.writeText(document.getElementById('summary').value);
  alert('Resumen copiado');
}

/* ===== Radar Chart ===== */
function drawRadar(labels, selfVals, leaderVals) {
  const canvas = document.getElementById('radarChart');
  const ctx = canvas.getContext('2d');

  // Make canvas sharp on high-DPI displays
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  const displayWidth = rect.width || 460;
  const displayHeight = displayWidth * 0.78;

  canvas.width = displayWidth * dpr;
  canvas.height = displayHeight * dpr;
  canvas.style.height = displayHeight + 'px';
  ctx.scale(dpr, dpr);

  const w = displayWidth;
  const h = displayHeight;
  const cx = w / 2;
  const cy = h / 2 + 8;
  const r = Math.min(w, h) * 0.3;
  const n = labels.length;

  ctx.clearRect(0, 0, w, h);
  if (!n) return;

  function point(i, val) {
    const angle = -Math.PI / 2 + i * 2 * Math.PI / n;
    const rr = r * (val / 5);
    return { x: cx + Math.cos(angle) * rr, y: cy + Math.sin(angle) * rr };
  }

  // Draw grid lines
  ctx.strokeStyle = 'rgba(183, 199, 204, 0.2)';
  ctx.lineWidth = 1;
  for (let lv = 1; lv <= 5; lv++) {
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const p = point(i, lv);
      i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y);
    }
    ctx.closePath();
    ctx.stroke();
  }

  // Draw axis lines and labels
  ctx.fillStyle = '#8eaab5';
  ctx.font = '11px Inter, Arial, sans-serif';
  ctx.textAlign = 'center';

  for (let i = 0; i < n; i++) {
    const outerPoint = point(i, 5);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(outerPoint.x, outerPoint.y);
    ctx.stroke();

    // Label positioning with offset
    const labelPoint = point(i, 5.8);
    const text = labels[i].length > 22 ? labels[i].slice(0, 20) + '…' : labels[i];
    ctx.fillText(text, labelPoint.x, labelPoint.y);
  }

  // Draw polygons
  function drawPoly(vals, strokeColor, fillColor) {
    ctx.beginPath();
    vals.forEach((val, i) => {
      const p = point(i, val);
      i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y);
    });
    ctx.closePath();
    ctx.fillStyle = fillColor;
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 2;
    ctx.fill();
    ctx.stroke();
  }

  drawPoly(selfVals, '#5aa9ff', 'rgba(90, 169, 255, 0.15)');
  drawPoly(leaderVals, '#00a862', 'rgba(0, 168, 98, 0.15)');

  // Draw dots on vertices
  function drawDots(vals, color) {
    vals.forEach((val, i) => {
      const p = point(i, val);
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
    });
  }

  drawDots(selfVals, '#5aa9ff');
  drawDots(leaderVals, '#00a862');
}

/* ===== Init ===== */
window.addEventListener('DOMContentLoaded', async () => {
  await loadSelectedConfig();
  loadSelectedCriteria();
});

// Redraw radar on window resize
window.addEventListener('resize', () => {
  if (currentConfig) evaluateAssessment(false);
});

/* ==========================================================
   CRITERIA-BASED EVALUATION SYSTEM
   ========================================================== */

let currentCriteria = null;     // parsed criteria YAML
let criteriaResponses = {};     // { dimKey: { itemIndex: 'pass'|'partial'|'fail'|'' } }

/* ===== Value Mapping ===== */
const CRITERIA_VALUES = {
  pass: 5.0,
  partial: 3.0,
  fail: 1.0
};

/* ===== Load Criteria ===== */
async function loadSelectedCriteria() {
  const path = document.getElementById('criteriaSelector').value;
  if (!path) {
    currentCriteria = null;
    criteriaResponses = {};
    document.getElementById('criteriaApp').innerHTML = '';
    return;
  }
  try {
    const resp = await fetch(path);
    if (!resp.ok) throw new Error('No se pudo cargar criterios');
    const data = jsyaml.load(await resp.text());
    currentCriteria = data;
    criteriaResponses = {};
    renderCriteriaForm(data);
  } catch (e) {
    document.getElementById('criteriaApp').innerHTML =
      `<p class="mini" style="color:#ff6b6b;">Error: ${e.message}</p>`;
  }
}

async function loadCustomCriteriaFile() {
  const file = document.getElementById('customCriteria').files[0];
  if (!file) return alert('Selecciona un archivo YAML de criterios');
  try {
    const data = jsyaml.load(await file.text());
    if (!data.dimensions) throw new Error('YAML debe tener "dimensions"');
    currentCriteria = data;
    criteriaResponses = {};
    renderCriteriaForm(data);
  } catch (e) {
    alert('Error al parsear criterios: ' + e.message);
  }
}

/* ===== Render Criteria Form ===== */
function renderCriteriaForm(criteriaData) {
  const dims = criteriaData.dimensions;
  if (!dims) {
    document.getElementById('criteriaApp').innerHTML =
      '<p class="mini">YAML sin dimensiones.</p>';
    return;
  }

  // Initialize responses
  Object.entries(dims).forEach(([key, dim]) => {
    criteriaResponses[key] = criteriaResponses[key] || {};
    (dim.mapped_items || []).forEach((_, idx) => {
      if (criteriaResponses[key][idx] === undefined) {
        criteriaResponses[key][idx] = '';
      }
    });
  });

  const dimBlocks = Object.entries(dims).map(([key, dim]) => {
    const items = dim.mapped_items || [];
    const itemRows = items.map((item, idx) => {
      const currentVal = criteriaResponses[key]?.[idx] || '';
      return `
        <div class="criteria-row">
          <span class="criteria-icon ${item.critical ? 'critical-icon' : 'normal-icon'}">
            ${item.critical ? '★' : '•'}
          </span>
          <div class="criteria-info">
            <div class="criteria-metric">${item.metric}</div>
            <div class="criteria-desc">${item.description || ''}</div>
          </div>
          <select class="criteria-select ${statusClass(currentVal)}"
                  data-dim="${key}" data-idx="${idx}"
                  onchange="onCriteriaChange(this)">
            <option value="">Sin evaluar</option>
            <option value="pass" ${currentVal === 'pass' ? 'selected' : ''}>Alcanza</option>
            <option value="partial" ${currentVal === 'partial' ? 'selected' : ''}>Alcanza Parcialmente</option>
            <option value="fail" ${currentVal === 'fail' ? 'selected' : ''}>No Alcanza</option>
          </select>
        </div>
      `;
    }).join('');

    const score = calculateDimensionScore(key, dims);
    const scoreClass = score === null ? '' : score >= 4 ? 'score-high' : score >= 2.5 ? 'score-mid' : 'score-low';

    return `
      <div class="criteria-dim open" id="critDim_${key}">
        <div class="criteria-dim-header" onclick="toggleCritDim('${key}')">
          <div class="criteria-dim-title">
            <strong>${dim.label}</strong>
            <span class="pill">${dim.weight}%</span>
          </div>
          <div class="criteria-dim-right">
            <span class="criteria-score-badge ${scoreClass}" id="critScore_${key}">
              ${score !== null ? score.toFixed(1) : '—'}
            </span>
            <span class="criteria-chevron">▼</span>
          </div>
        </div>
        <div class="criteria-items">
          ${itemRows}
        </div>
      </div>
    `;
  }).join('');

  // Count progress
  const { evaluated, total } = getCriteriaProgress(dims);
  const pct = total > 0 ? Math.round((evaluated / total) * 100) : 0;

  document.getElementById('criteriaApp').innerHTML = `
    ${dimBlocks}
    <div class="criteria-progress-bar">
      <div class="criteria-progress-track">
        <div class="criteria-progress-fill" id="critProgressFill" style="width:${pct}%"></div>
      </div>
      <span class="criteria-progress-text" id="critProgressText">${evaluated}/${total} (${pct}%)</span>
    </div>
    <div class="criteria-apply-row" style="margin-top:12px;">
      <button class="criteria-apply-btn" onclick="applyCriteriaToAssessment()">✓ Aplicar al Assessment</button>
    </div>
  `;
}

/* ===== Helpers ===== */
function statusClass(val) {
  if (val === 'pass') return 'status-pass';
  if (val === 'partial') return 'status-partial';
  if (val === 'fail') return 'status-fail';
  return '';
}

function toggleCritDim(key) {
  document.getElementById('critDim_' + key)?.classList.toggle('open');
}

/* ===== Score Calculation ===== */
function calculateDimensionScore(dimKey, dims) {
  const dim = dims[dimKey];
  const items = dim.mapped_items || [];
  const responses = criteriaResponses[dimKey] || {};

  let totalWeight = 0;
  let weightedSum = 0;

  items.forEach((item, idx) => {
    const val = responses[idx];
    if (!val || val === '') return; // skip unevaluated
    const itemWeight = item.critical ? 1.5 : 1.0;
    weightedSum += CRITERIA_VALUES[val] * itemWeight;
    totalWeight += itemWeight;
  });

  if (totalWeight === 0) return null;
  return weightedSum / totalWeight;
}

function getCriteriaProgress(dims) {
  let evaluated = 0, total = 0;
  Object.entries(dims).forEach(([key, dim]) => {
    const items = dim.mapped_items || [];
    items.forEach((_, idx) => {
      total++;
      if (criteriaResponses[key]?.[idx] && criteriaResponses[key][idx] !== '') {
        evaluated++;
      }
    });
  });
  return { evaluated, total };
}

/* ===== On Change Handler ===== */
function onCriteriaChange(selectEl) {
  const dimKey = selectEl.dataset.dim;
  const idx = parseInt(selectEl.dataset.idx);
  const val = selectEl.value;

  // Update state
  if (!criteriaResponses[dimKey]) criteriaResponses[dimKey] = {};
  criteriaResponses[dimKey][idx] = val;

  // Update select color
  selectEl.className = 'criteria-select ' + statusClass(val);

  // Recalculate dimension score
  const dims = currentCriteria.dimensions;
  const score = calculateDimensionScore(dimKey, dims);
  const badge = document.getElementById('critScore_' + dimKey);
  if (badge) {
    badge.textContent = score !== null ? score.toFixed(1) : '—';
    badge.className = 'criteria-score-badge ' +
      (score === null ? '' : score >= 4 ? 'score-high' : score >= 2.5 ? 'score-mid' : 'score-low');
  }

  // Update progress bar
  const { evaluated, total } = getCriteriaProgress(dims);
  const pct = total > 0 ? Math.round((evaluated / total) * 100) : 0;
  const fill = document.getElementById('critProgressFill');
  const text = document.getElementById('critProgressText');
  if (fill) fill.style.width = pct + '%';
  if (text) text.textContent = `${evaluated}/${total} (${pct}%)`;
}

/* ===== Apply Criteria to Assessment ===== */
function applyCriteriaToAssessment() {
  if (!currentCriteria || !currentConfig) {
    alert('Carga una configuración y criterios primero.');
    return;
  }

  const dims = currentCriteria.dimensions;
  const configDims = currentConfig.scoring.dimensions;

  Object.keys(dims).forEach(dimKey => {
    const score = calculateDimensionScore(dimKey, dims);
    if (score === null) return;

    // Clamp to slider range [1, 5] and snap to 0.5 steps
    const clamped = Math.max(1, Math.min(5, score));
    const snapped = Math.round(clamped * 2) / 2;

    // Update Self slider if it exists
    const slider = document.getElementById('self_' + dimKey);
    if (slider) {
      slider.value = snapped;
      const label = document.getElementById('self_' + dimKey + '_value');
      if (label) label.innerText = snapped.toFixed(1);
    }
  });

  // Trigger recalculation
  evaluateAssessment(false);
}

/* ===== Override Export to Include Criteria Detail ===== */
const _originalDownloadJSON = downloadJSON;
downloadJSON = function() {
  evaluateAssessment();
  const result = { ...lastResult };

  // Add criteria detail if available
  if (currentCriteria) {
    const dims = currentCriteria.dimensions;
    result.criteria_evaluation = {};

    Object.entries(dims).forEach(([key, dim]) => {
      const items = dim.mapped_items || [];
      result.criteria_evaluation[key] = {
        label: dim.label,
        weight: dim.weight,
        calculated_score: calculateDimensionScore(key, dims),
        items: items.map((item, idx) => ({
          metric: item.metric,
          critical: item.critical || false,
          response: criteriaResponses[key]?.[idx] || 'sin_evaluar',
          value: CRITERIA_VALUES[criteriaResponses[key]?.[idx]] || null
        }))
      };
    });
  }

  const blob = new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'growth-assessment.json';
  anchor.click();
  URL.revokeObjectURL(url);
};

/* ===== Override Summary to Include Criteria Detail ===== */
const _originalSummary = summary;
summary = function(result) {
  let base = _originalSummary(result);

  if (currentCriteria) {
    const dims = currentCriteria.dimensions;
    let criteriaSection = '\n\n## Evaluación por Criterios\n';

    Object.entries(dims).forEach(([key, dim]) => {
      const score = calculateDimensionScore(key, dims);
      criteriaSection += `\n### ${dim.label} (${dim.weight}%) — Score: ${score !== null ? score.toFixed(1) : 'N/A'}\n`;
      criteriaSection += '| Criterio | Crítico | Resultado |\n|---|:---:|---|\n';

      (dim.mapped_items || []).forEach((item, idx) => {
        const resp = criteriaResponses[key]?.[idx] || '';
        const label = resp === 'pass' ? '✅ Alcanza' :
                     resp === 'partial' ? '⚠️ Parcial' :
                     resp === 'fail' ? '❌ No Alcanza' : '⬜ Sin evaluar';
        criteriaSection += `| ${item.metric} | ${item.critical ? '★' : ''} | ${label} |\n`;
      });
    });

    base += criteriaSection;
  }

  return base;
};

/* ==========================================================
   PDF EXPORT
   ========================================================== */

async function exportPDF() {
  // Guard
  if (!lastResult) {
    evaluateAssessment(false);
    if (!lastResult) return alert('Recalcula el assessment antes de exportar.');
  }

  const btn = document.getElementById('exportPdfBtn');
  if (btn) { btn.disabled = true; btn.textContent = '⏳ Generando...'; }

  try {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

    /* ── constants ── */
    const PW = 210, PH = 297, M = 14, CW = PW - M * 2;

    /* ── color helpers ── */
    const C = {
      darkBg:   [7,  24,  32],
      darkBg2:  [10, 30,  42],
      gold:     [255, 200, 87],
      skyBlue:  [90, 169, 255],
      green:    [0,  168,  98],
      red:      [231, 76,  60],
      yellow:   [244,162,  97],
      textDark: [20,  35,  50],
      textMid:  [90, 115, 130],
      textLight:[180,200,210],
      border:   [210,225,235],
      rowA:     [240,248,255],
      rowB:     [252,255,255],
      white:    [255,255,255],
    };

    const setRGB  = (c) => doc.setTextColor(...c);
    const fillRGB = (c) => doc.setFillColor(...c);
    const drawRGB = (c) => doc.setDrawColor(...c);

    /* ── page state ── */
    let y = 0;
    let pageNum = 1;

    function newPage() {
      doc.addPage();
      pageNum++;
      y = M;
      addPageHeader();
    }

    function checkY(needed) {
      if (y + needed > PH - 18) { newPage(); }
    }

    /* ── mini header on subsequent pages ── */
    function addPageHeader() {
      fillRGB(C.darkBg);
      doc.rect(0, 0, PW, 10, 'F');
      setRGB(C.gold);
      doc.setFontSize(7); doc.setFont('helvetica', 'bold');
      doc.text('Growth Assessment Framework', M, 7);
      setRGB(C.textLight);
      doc.setFont('helvetica', 'normal');
      doc.text(lastResult.metadata.config_name || '', PW - M, 7, { align: 'right' });
      y = 16;
    }

    /* ═══════════════════════════════════════════════
       PAGE 1 — COVER HEADER
    ═══════════════════════════════════════════════ */
    fillRGB(C.darkBg);
    doc.rect(0, 0, PW, 44, 'F');

    // Accent line
    fillRGB(C.gold);
    doc.rect(0, 44, PW, 1.5, 'F');

    // Title
    setRGB(C.gold);
    doc.setFontSize(20); doc.setFont('helvetica', 'bold');
    doc.text('Growth Assessment', M, 18);
    setRGB(C.skyBlue);
    doc.setFontSize(20);
    doc.text('Framework', M + 73, 18);

    setRGB(C.textLight);
    doc.setFontSize(9); doc.setFont('helvetica', 'normal');
    doc.text(lastResult.metadata.config_name || 'Assessment', M, 28);
    const dateStr = new Date().toLocaleDateString('es-ES', { year:'numeric', month:'long', day:'numeric' });
    doc.text(dateStr, PW - M, 28, { align: 'right' });

    // Employee / Evaluator chips
    const employee = lastResult.employee || '—';
    const evaluator = lastResult.evaluator || '—';
    setRGB(C.textLight);
    doc.setFontSize(8);
    doc.text(`Profesional: ${employee}    |    Evaluador: ${evaluator}    |    Nivel: ${lastResult.current_level || '—'} → ${lastResult.target_level || '—'}`, M, 38);

    y = 52;

    /* ═══════════════════════════════════════════════
       SCORE BOX
    ═══════════════════════════════════════════════ */
    const decision   = lastResult.recommendation || '';
    const finalScore = lastResult.final_score ?? 0;
    const gatesOk    = lastResult.gates_ok;

    // Determine decision color
    let decColor = C.yellow;
    const dl = decision.toLowerCase();
    if (dl.includes('promover') && !dl.includes('no')) decColor = C.green;
    else if (dl.includes('no promover') || dl.includes('no alcanza')) decColor = C.red;

    // Box background
    fillRGB([18, 38, 52]);
    drawRGB([34, 70, 90]);
    doc.roundedRect(M, y, CW, 28, 4, 4, 'FD');

    // Score number
    setRGB(C.gold);
    doc.setFontSize(32); doc.setFont('helvetica', 'bold');
    doc.text(finalScore.toFixed(2), M + 8, y + 19);

    // Score label
    setRGB(C.textMid);
    doc.setFontSize(8); doc.setFont('helvetica', 'normal');
    doc.text('Score Final', M + 8, y + 25);

    // Divider
    drawRGB(C.border);
    doc.line(M + 42, y + 5, M + 42, y + 23);

    // Decision
    setRGB(decColor);
    doc.setFontSize(13); doc.setFont('helvetica', 'bold');
    doc.text(decision, M + 48, y + 14);

    // Gates
    setRGB(gatesOk ? C.green : C.red);
    doc.setFontSize(8); doc.setFont('helvetica', 'normal');
    doc.text(`Gates: ${gatesOk ? '✓ OK' : '✗ Pendientes'}`, M + 48, y + 22);

    // Growth / Leader subscores
    setRGB(C.textMid);
    doc.setFontSize(7.5);
    doc.text(`Growth: ${lastResult.growth_score?.toFixed(2)} · Leader: ${lastResult.leader_score?.toFixed(2)}`, PW - M - 3, y + 25, { align: 'right' });

    y += 35;

    /* ═══════════════════════════════════════════════
       RADAR CHART
    ═══════════════════════════════════════════════ */
    const canvas = document.getElementById('radarChart');
    if (canvas) {
      try {
        const imgData = canvas.toDataURL('image/png');
        const chartW = 72, chartH = 56;
        const cx = (PW - chartW) / 2;
        doc.addImage(imgData, 'PNG', cx, y, chartW, chartH);
        setRGB(C.textMid);
        doc.setFontSize(7.5); doc.setFont('helvetica', 'normal');
        doc.text('Radar · Self (azul) vs Leader (verde)', PW / 2, y + chartH + 5, { align: 'center' });
        y += chartH + 10;
      } catch (_) { y += 4; }
    }

    /* ═══════════════════════════════════════════════
       GAP ANALYSIS TABLE
    ═══════════════════════════════════════════════ */
    checkY(40);

    // Section title
    setRGB(C.textDark);
    doc.setFontSize(11); doc.setFont('helvetica', 'bold');
    doc.text('Gap Analysis', M, y);
    y += 6;

    // Table header
    const gCols = [CW * 0.50, CW * 0.16, CW * 0.16, CW * 0.18];
    const gX    = [M, M + gCols[0], M + gCols[0] + gCols[1], M + gCols[0] + gCols[1] + gCols[2]];

    fillRGB(C.darkBg2);
    doc.rect(M, y, CW, 7, 'F');
    setRGB([190, 215, 230]);
    doc.setFontSize(7.5); doc.setFont('helvetica', 'bold');
    ['DIMENSIÓN', 'SELF', 'LEADER', 'GAP'].forEach((h, i) => {
      doc.text(h, gX[i] + 2, y + 5);
    });
    y += 7;

    // Rows
    const gaps = lastResult.gap_analysis || [];
    gaps.forEach((g, i) => {
      checkY(8);
      fillRGB(i % 2 === 0 ? C.rowA : C.rowB);
      doc.rect(M, y, CW, 7, 'F');
      drawRGB(C.border);
      doc.rect(M, y, CW, 7, 'S');

      setRGB(C.textDark);
      doc.setFontSize(8); doc.setFont('helvetica', 'normal');
      doc.text(g.label || '—', gX[0] + 2, y + 5);
      doc.text(g.self?.toFixed(1) ?? '—', gX[1] + 2, y + 5);
      doc.text(g.leader?.toFixed(1) ?? '—', gX[2] + 2, y + 5);

      const gap = g.gap ?? 0;
      setRGB(gap < -0.4 ? C.red : gap > 0.4 ? C.green : C.textMid);
      doc.setFont('helvetica', 'bold');
      doc.text((gap >= 0 ? '+' : '') + gap.toFixed(1), gX[3] + 2, y + 5);

      y += 7;
    });

    y += 10;

    /* ═══════════════════════════════════════════════
       CRITERIA EVALUATION (if loaded)
    ═══════════════════════════════════════════════ */
    if (currentCriteria) {
      checkY(20);

      // Accent separator
      fillRGB(C.gold);
      doc.rect(M, y, CW, 1.2, 'F');
      y += 5;

      setRGB(C.textDark);
      doc.setFontSize(12); doc.setFont('helvetica', 'bold');
      doc.text('Evaluación por Criterios', M, y);
      y += 8;

      const dims = currentCriteria.dimensions;
      const { evaluated, total } = getCriteriaProgress(dims);
      setRGB(C.textMid);
      doc.setFontSize(8); doc.setFont('helvetica', 'normal');
      doc.text(`Criterios evaluados: ${evaluated} / ${total}`, M, y);
      y += 8;

      // Criteria cols
      const cCols = [CW * 0.06, CW * 0.58, CW * 0.36];
      const cX    = [M, M + cCols[0], M + cCols[0] + cCols[1]];

      Object.entries(dims).forEach(([key, dim]) => {
        const dimScore = calculateDimensionScore(key, dims);
        const items    = dim.mapped_items || [];

        checkY(14);

        // Dimension header bar
        fillRGB(C.darkBg2);
        doc.rect(M, y, CW, 8, 'F');

        // Gold left accent
        fillRGB(C.gold);
        doc.rect(M, y, 3, 8, 'F');

        setRGB(C.gold);
        doc.setFontSize(9); doc.setFont('helvetica', 'bold');
        doc.text(`${dim.label}`, M + 6, y + 5.5);

        // Weight pill
        fillRGB([34, 70, 90]);
        doc.roundedRect(M + 6 + doc.getTextWidth(dim.label) + 4, y + 2, 18, 4.5, 1.5, 1.5, 'F');
        setRGB(C.skyBlue);
        doc.setFontSize(7);
        doc.text(`${dim.weight}%`, M + 6 + doc.getTextWidth(dim.label) + 13, y + 5.5, { align: 'center' });

        // Score badge
        if (dimScore !== null) {
          const sc = dimScore;
          const sbg = sc >= 4 ? [0, 90, 50] : sc >= 2.5 ? [100, 65, 10] : [100, 20, 20];
          const sfc = sc >= 4 ? C.green : sc >= 2.5 ? C.yellow : C.red;
          fillRGB(sbg);
          doc.roundedRect(PW - M - 18, y + 1.5, 16, 5, 1.5, 1.5, 'F');
          setRGB(sfc);
          doc.setFontSize(8); doc.setFont('helvetica', 'bold');
          doc.text(sc.toFixed(1), PW - M - 10, y + 5.5, { align: 'center' });
        }

        y += 8;

        // Column sub-header
        fillRGB([230, 242, 250]);
        doc.rect(M, y, CW, 5.5, 'F');
        setRGB(C.textMid);
        doc.setFontSize(7); doc.setFont('helvetica', 'bold');
        doc.text('★', cX[0] + 1, y + 4);
        doc.text('Criterio', cX[1] + 2, y + 4);
        doc.text('Resultado', cX[2] + 2, y + 4);
        y += 5.5;

        // Item rows
        items.forEach((item, idx) => {
          checkY(7);

          fillRGB(idx % 2 === 0 ? C.rowA : C.rowB);
          doc.rect(M, y, CW, 6.5, 'F');

          // Critical star
          if (item.critical) {
            setRGB(C.gold);
            doc.setFontSize(8); doc.setFont('helvetica', 'bold');
            doc.text('★', cX[0] + 1, y + 4.7);
          }

          // Metric text (truncate)
          setRGB(C.textDark);
          doc.setFontSize(7.5); doc.setFont('helvetica', 'normal');
          const maxChars = 62;
          const metricTxt = item.metric.length > maxChars ? item.metric.slice(0, maxChars - 1) + '…' : item.metric;
          doc.text(metricTxt, cX[1] + 2, y + 4.7);

          // Response
          const resp = criteriaResponses[key]?.[idx] || '';
          let respLabel = 'Sin evaluar';
          let respColor = C.textMid;
          let respBg    = null;
          if (resp === 'pass')    { respLabel = 'Alcanza';              respColor = C.green;  respBg = [0, 60, 30]; }
          if (resp === 'partial') { respLabel = 'Alcanza Parcialmente'; respColor = C.yellow; respBg = [70, 45, 5]; }
          if (resp === 'fail')    { respLabel = 'No Alcanza';           respColor = C.red;    respBg = [70, 15, 15]; }

          if (respBg) {
            fillRGB(respBg);
            const lw = doc.getTextWidth(respLabel) + 6;
            doc.roundedRect(PW - M - lw - 1, y + 1, lw, 4.5, 1.5, 1.5, 'F');
          }
          setRGB(respColor);
          doc.setFont('helvetica', resp ? 'bold' : 'normal');
          doc.text(respLabel, PW - M - 3, y + 4.7, { align: 'right' });

          y += 6.5;
        });

        y += 5;
      });
    }

    /* ═══════════════════════════════════════════════
       FOOTER on every page
    ═══════════════════════════════════════════════ */
    const totalPages = doc.internal.getNumberOfPages();
    for (let p = 1; p <= totalPages; p++) {
      doc.setPage(p);
      fillRGB(C.darkBg);
      doc.rect(0, PH - 11, PW, 11, 'F');
      fillRGB(C.gold);
      doc.rect(0, PH - 11, PW, 0.8, 'F');
      setRGB(C.textMid);
      doc.setFontSize(7); doc.setFont('helvetica', 'normal');
      doc.text('Growth Assessment Framework v0.3.3', M, PH - 4);
      doc.text(`Página ${p} / ${totalPages}`, PW - M, PH - 4, { align: 'right' });
    }

    /* ═══════════════════════════════════════════════
       SAVE
    ═══════════════════════════════════════════════ */
    const filename = `growth-assessment-${(lastResult.employee || 'report').replace(/\s+/g, '-').toLowerCase()}.pdf`;
    doc.save(filename);

  } catch (err) {
    console.error('exportPDF error:', err);
    alert('Error al generar PDF: ' + err.message);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = '⬇ Export PDF'; }
  }
}
