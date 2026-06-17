# 📊 Growth Assessment Framework

**Versión:** v0.3.4  
**Tipo:** Herramienta web · Sin instalación · Funciona en el navegador

---

## ¿Qué es esto?

Una herramienta que ayuda a los **líderes de equipo y áreas de Personas** a evaluar el crecimiento profesional de sus colaboradores de forma estructurada, visual y exportable.

En lugar de llenar planillas de Excel o documentos de Word dispersos, esta herramienta centraliza la evaluación en una sola pantalla: el profesional se autoevalúa, el líder califica, y el sistema genera automáticamente un puntaje, un gráfico radar y una recomendación de promoción.

---

## ¿Para quién es?

| Rol | ¿Cómo la usa? |
|---|---|
| **Líder de equipo** | Evalúa a sus colaboradores, compara su visión con la del profesional y obtiene una recomendación objetiva |
| **Área de Personas / RRHH** | Configura los criterios de evaluación según el perfil o rol, y exporta los resultados |
| **Profesional evaluado** | Se autoevalúa criterio por criterio y ve en tiempo real dónde están sus brechas |

---

## ¿Cómo funciona?

El proceso de evaluación tiene **tres pasos simples:**

### 1. 📋 Evaluar criterios (nuevo en v0.3.4)

La herramienta carga automáticamente el **template de criterios del área IT** (basado en el template histórico de Plan de Carrera). Para cada criterio aparece un desplegable con 3 opciones:

| Opción | Significado | Puntaje |
|---|---|---|
| ✅ **Alcanza** | Cumple completamente el criterio para su nivel | 5.0 |
| ⚠️ **Alcanza Parcialmente** | Cumple en parte, con oportunidades de mejora | 3.0 |
| ❌ **No Alcanza** | No cumple el criterio esperado para su nivel | 1.0 |

Los criterios se agrupan en **4 dimensiones** que reflejan los pilares del crecimiento profesional en tecnología:

| Dimensión | Peso | ¿Qué mide? |
|---|:---:|---|
| **Delivery & Execution** | 25% | Capacidad de entregar resultados concretos y de calidad |
| **Technical Excellence** | 30% | Dominio técnico, buenas prácticas y aplicación del conocimiento |
| **Ownership & Platform Mindset** | 25% | Responsabilidad, autonomía y visión de producto/plataforma |
| **Behavioral Impact** | 20% | Comunicación, colaboración y liderazgo situacional |

> ⭐ Los criterios marcados con **★** son **críticos** — tienen el doble de peso en el cálculo del puntaje de esa dimensión.

---

### 2. 🎯 Aplicar al Assessment

Una vez completados los criterios, el botón **"✓ Aplicar al Assessment"** transfiere automáticamente los puntajes calculados a los sliders de autoevaluación (Self). El líder puede luego ajustar su propia visión de forma independiente.

---

### 3. 📤 Exportar resultados

Al finalizar, hay tres formas de exportar:

| Botón | ¿Qué genera? |
|---|---|
| **⬇ Export PDF** | Un documento PDF de 2 páginas listo para compartir o archivar |
| **Export JSON** | Un archivo de datos estructurado para integrar con otros sistemas |
| **Copiar resumen** | Texto formateado para pegar directamente en Confluence o Notion |

---

## ¿Cómo se calcula el puntaje final?

El puntaje final (escala 1–5) combina dos perspectivas:

```
Puntaje Final = (80% × Autoevaluación ponderada) + (20% × Evaluación del Líder)
```

Cada dimensión aporta según su peso. El resultado determina la recomendación:

| Rango | Recomendación |
|---|---|
| 4.0 – 5.0 | ✅ Promover |
| 3.0 – 3.9 | ⚠️ No promover aún — trabajar brechas |
| 1.0 – 2.9 | ❌ No promover — plan de mejora requerido |

> **Importante:** La herramienta genera una *recomendación automática*, pero la **decisión final de promoción siempre corresponde al líder** considerando también evidencia cualitativa, feedback sostenido y proceso de calibración del área.

---

## Cómo iniciar la herramienta

### Opción A — Con Python (recomendada)

```bash
# Desde la carpeta del proyecto:
python3 serve.py
```

Luego abrir en el navegador:
```
http://localhost:8080
```

### Opción B — Con Python estándar

```bash
python3 -m http.server 8080
```

> ⚠️ Con la Opción B, el navegador puede mostrar versiones en caché. Si algo no se actualiza, usa Cmd+Shift+R (Mac) o Ctrl+Shift+R (Windows) para forzar recarga.

---

## Configuraciones disponibles

La herramienta incluye 4 perfiles de evaluación, seleccionables desde el menú "Config":

| Perfil | ¿Para quién? |
|---|---|
| **Legacy IT Career Compatible** | Basado en el template histórico del área IT |
| **Software Engineering** | Enfocado en desarrollo de software |
| **Platform Engineering** | Orientado a plataforma, infraestructura y DevOps |
| **DevSecOps** | Especializado en seguridad y operaciones |

También se puede **subir un YAML personalizado** para equipos con criterios específicos.

---

## Cargar criterios personalizados

Si tu área tiene sus propios criterios de evaluación, se pueden cargar como un archivo `.yaml` con esta estructura:

```yaml
dimensions:
  mi_dimension:
    label: "Nombre de la Dimensión"
    weight: 30      # Peso porcentual (todos deben sumar 100)
    mapped_items:
      - metric: "Nombre del criterio"
        description: "Descripción clara del criterio"
        critical: false   # true = este criterio pesa el doble
      - metric: "Criterio crítico"
        description: "Descripción"
        critical: true
```

Una vez preparado el archivo, usar el botón **"Subir custom"** en la sección de criterios.

---

## Estructura del proyecto

```
growth-assessment-framework/
│
├── index.html                          ← Aplicación principal (abrir en navegador)
├── styles.css                          ← Estilos visuales
├── serve.py                            ← Servidor local sin caché
│
├── src/
│   └── app.js                          ← Lógica de la aplicación
│
├── configs/
│   ├── legacy-it-career-compatible.yaml   ← Config IT (por defecto)
│   ├── software-engineering.yaml
│   ├── platform-engineering.yaml
│   ├── devsecops.yaml
│   └── knowledge-base/
│       └── legacy-template-mapping.yaml   ← Template de criterios IT
│
└── docs/                               ← Documentación técnica adicional
```

---

## Historial de versiones

| Versión | Cambios principales |
|---|---|
| **v0.3.4** | Export PDF · Evaluación granular por criterios · Carga de criterios custom · Barra de progreso |
| **v0.3.3** | Base de conocimiento legacy IT · Radar Chart Self vs Leader · Mapa de criterios históricos |
| **v0.3.x** | YAML dinámico · Self Assessment · Gap Analysis · Export JSON · Resumen Confluence |

---

## Preguntas frecuentes

**¿Los datos se guardan en algún servidor?**  
No. Todo funciona en el navegador localmente. Ningún dato sale de tu computadora.

**¿Se puede usar sin internet?**  
Casi todo funciona sin internet. El único componente que requiere conexión son las fuentes tipográficas de Google Fonts (solo afecta el estilo visual, no la funcionalidad).

**¿Qué pasa si cierro el navegador?**  
Los criterios evaluados se pierden. Por eso se recomienda exportar el PDF o el JSON antes de cerrar.

**¿Puedo usarlo para evaluar a todo el equipo?**  
Sí. Simplemente repite el proceso para cada persona: carga criterios, evalúa, exporta PDF, y tendrás un documento por colaborador.

**¿Quién puede modificar los criterios de evaluación?**  
Cualquier persona que tenga acceso al archivo `configs/knowledge-base/legacy-template-mapping.yaml` puede modificarlo. Se recomienda coordinar con el área de Personas antes de hacer cambios.

---

*Desarrollado para el área de Ingeniería IT · Uso interno*
