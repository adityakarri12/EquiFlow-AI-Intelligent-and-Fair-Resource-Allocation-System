import React, { useMemo, useRef, useState, useEffect } from 'react';
import axios from 'axios';
import { Database, UploadCloud, CheckCircle, Info, Cloud, FlaskConical, Gauge, Workflow } from 'lucide-react';
import { motion } from 'framer-motion';

const DOMAIN_DATA_DOCS = {
  DISASTER: {
    title: 'Disaster Intelligence Data Hub',
    desc: 'Ingest hazard-event streams and disaster severity vectors tailored for relief allocation.',
    inputSchema: ['region_id', 'population', 'disaster_severity', 'vulnerability_index', 'infrastructure_damage'],
    outputSchema: ['predicted_demand', 'priority_score', 'cluster', 'recommended_allocation'],
    sampleCsv: `region_id,population,disaster_severity,vulnerability_index,infrastructure_damage\nCoastal_Zone_A,420000,8.2,0.82,0.74\nFlood_Basin_12,180000,6.9,0.77,0.58`,
  },
  HEALTHCARE: {
    title: 'Healthcare Capacity Data Hub',
    desc: 'Ingest epidemiological and hospital-capacity vectors for medical resource allocation.',
    inputSchema: ['region_id', 'population', 'hospital_volume', 'disease_severity', 'patient_density'],
    outputSchema: ['predicted_demand', 'priority_score', 'cluster', 'recommended_allocation'],
    sampleCsv: `region_id,population,hospital_volume,disease_severity,patient_density\nMetro_Health_01,980000,640,7.3,420.5\nDistrict_Care_07,320000,150,8.1,610.4`,
  },
  FOOD: {
    title: 'Food Security Data Hub',
    desc: 'Ingest nutrition risk and logistics vectors for fair food distribution optimization.',
    inputSchema: ['region_id', 'population', 'starvation_index', 'food_logistics_cost', 'food_spoilage_rate'],
    outputSchema: ['predicted_demand', 'priority_score', 'cluster', 'recommended_allocation'],
    sampleCsv: `region_id,population,starvation_index,food_logistics_cost,food_spoilage_rate\nRation_Node_Alpha,540000,8.6,44.2,0.31\nDryland_Corridor_9,210000,7.4,38.7,0.26`,
  },
};

function DataHub({ domain }) {
  const [loading, setLoading] = useState(false);
  const [statusText, setStatusText] = useState(null);
  const [catalog, setCatalog] = useState(null);
  const [activeSource, setActiveSource] = useState(() => localStorage.getItem(`equiflow_source_${domain}`) || '');
  const [pipelineInsights, setPipelineInsights] = useState(null);
  const fileInputRef = useRef(null);

  const domainDoc = DOMAIN_DATA_DOCS[domain] || DOMAIN_DATA_DOCS.DISASTER;

  useEffect(() => {
    const loadSources = async () => {
      try {
        const res = await axios.get('/api/data/sources');
        setCatalog(res.data);

        const saved = localStorage.getItem(`equiflow_source_${domain}`);
        const fallback = res.data?.default_source_by_domain?.[domain];
        setActiveSource(saved || fallback || '');
      } catch (error) {
        setStatusText('Unable to load source catalog from backend.');
      }
    };

    loadSources();
  }, [domain]);

  const sourceEntries = useMemo(() => {
    if (!catalog?.catalog?.[domain]) return [];
    return Object.entries(catalog.catalog[domain]).map(([key, meta]) => ({ key, ...meta }));
  }, [catalog, domain]);

  const switchApiSource = async (sourceKey) => {
    setLoading(true);
    setStatusText(null);
    setPipelineInsights(null);

    try {
      const res = await axios.post('/api/data/switch-api', { source: sourceKey, domain });
      const resolvedSource = res.data.source || sourceKey;
      setActiveSource(resolvedSource);
      localStorage.setItem(`equiflow_source_${domain}`, resolvedSource);
      setStatusText(
        `Retrained ${domain} pipeline from ${res.data.source_meta?.name || resolvedSource}. Rows: ${res.data.rows}.`
      );
      setPipelineInsights({
        reliability: res.data.reliability,
        quality: res.data.quality_report,
        fallbackReason: res.data.fallback_reason,
      });
    } catch (error) {
      const status = error?.response?.status;
      const detail = error?.response?.data?.detail || 'Unknown backend error.';
      if (status === 403) {
        setStatusText('Permission denied: only Admin or Analyst role can retrain data sources.');
      } else if (status === 401) {
        setStatusText('Authentication required. Please log in again.');
      } else {
        setStatusText(`Source switch failed: ${detail}`);
      }
    }

    setLoading(false);
  };

  const handleFileUpload = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setLoading(true);
    setStatusText(null);
    setPipelineInsights(null);

    const formData = new FormData();
    formData.append('file', file);

    try {
      const res = await axios.post('/api/data/upload-dataset', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setStatusText(`Uploaded ${res.data.rows} rows. Backend inferred domain: ${res.data.domain}.`);
      setPipelineInsights({
        quality: res.data.quality_report,
      });
    } catch (error) {
      const status = error?.response?.status;
      const detail = error?.response?.data?.detail || 'Invalid data format.';
      if (status === 403) {
        setStatusText('Permission denied: only Admin or Analyst role can upload/retrain datasets.');
      } else if (status === 401) {
        setStatusText('Authentication required. Please log in again.');
      } else {
        setStatusText(`CSV upload failed: ${detail}`);
      }
    }

    setLoading(false);
  };

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
      <h1 className="title">{domainDoc.title}</h1>
      <p className="subtitle">{domainDoc.desc}</p>

      <div className="info-box">
        <Info color="#8b5cf6" size={24} style={{ flexShrink: 0 }} />
        <div>
          <strong style={{ color: '#fff', fontSize: '1.05rem' }}>Domain-Coupled Data Contracts</strong>
          <p className="info-text" style={{ marginTop: '4px' }}>
            Each domain uses tailored input features and domain-correct output metrics. Switching domain changes data ingestion,
            model retraining, and all downstream allocation analytics.
          </p>
        </div>
      </div>

      <div className="grid-2 mt-4">
        <motion.div className="glass-panel" whileHover={{ boxShadow: '0 12px 30px rgba(6, 182, 212, 0.2)' }}>
          <h3 style={{ fontSize: '1.4rem', marginBottom: '18px' }}>Live API and Demo Sources</h3>
          <p style={{ color: '#94a3b8', marginBottom: '16px', fontSize: '0.9rem' }}>
            Select one source and retrain the backend pipeline for current operational domain.
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {sourceEntries.map((entry) => {
              const isActive = activeSource === entry.key;
              const icon = entry.kind === 'api' ? (
                <Cloud color={isActive ? '#06b6d4' : '#94a3b8'} size={22} />
              ) : (
                <FlaskConical color={isActive ? '#10b981' : '#94a3b8'} size={22} />
              );

              return (
                <motion.button
                  key={entry.key}
                  whileHover={{ scale: 1.01 }}
                  type="button"
                  onClick={() => switchApiSource(entry.key)}
                  disabled={loading}
                  style={{
                    border: isActive ? '1px solid #06b6d4' : '1px solid rgba(255,255,255,0.1)',
                    background: isActive ? 'rgba(6,182,212,0.12)' : 'rgba(0,0,0,0.28)',
                    borderRadius: '12px',
                    padding: '14px',
                    display: 'flex',
                    gap: '12px',
                    alignItems: 'center',
                    textAlign: 'left',
                    color: '#fff',
                    cursor: 'pointer',
                  }}
                >
                  <span>{icon}</span>
                  <div style={{ flex: 1 }}>
                    <p style={{ margin: 0, fontWeight: 700, fontSize: '0.95rem' }}>{entry.name}</p>
                    <p style={{ margin: '3px 0 0 0', color: '#94a3b8', fontSize: '0.8rem' }}>{entry.description}</p>
                    <p style={{ margin: '4px 0 0 0', color: '#cbd5e1', fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                      {entry.kind === 'api' ? 'Live API Source' : 'Demo Dataset Source'}
                    </p>
                  </div>
                  {isActive && <CheckCircle color="#06b6d4" size={18} />}
                </motion.button>
              );
            })}
          </div>

          {loading && <p className="pulse-anim" style={{ marginTop: '14px', color: '#06b6d4' }}>Retraining pipeline...</p>}
          {!loading && statusText && <p style={{ marginTop: '14px', color: '#10b981', fontWeight: 600 }}>{statusText}</p>}

          {pipelineInsights?.reliability && (
            <div style={{ marginTop: '14px', background: 'rgba(0,0,0,0.35)', borderRadius: '12px', padding: '12px' }}>
              <p style={{ margin: 0, color: '#f8fafc', fontWeight: 700, fontSize: '0.9rem' }}>Source Reliability Telemetry</p>
              <p style={{ margin: '6px 0 0 0', color: '#7dd3fc', fontSize: '0.82rem' }}>
                Overall: {pipelineInsights.reliability.overall_score} | Quality: {pipelineInsights.reliability.quality_score} |
                Latency Score: {pipelineInsights.reliability.latency_score}
              </p>
            </div>
          )}

          {pipelineInsights?.quality && (
            <div style={{ marginTop: '10px', background: 'rgba(2, 6, 23, 0.55)', borderRadius: '12px', padding: '12px' }}>
              <p style={{ margin: 0, color: '#f8fafc', fontWeight: 700, fontSize: '0.9rem' }}>Data Quality Report</p>
              <p style={{ margin: '6px 0 0 0', color: '#cbd5e1', fontSize: '0.8rem' }}>
                Rows: {pipelineInsights.quality.rows_before}{' -> '}{pipelineInsights.quality.rows_after},
                Duplicates Removed: {pipelineInsights.quality.duplicate_region_ids_removed},
                Quality Score: {pipelineInsights.quality.quality_score}
              </p>
              {pipelineInsights.fallbackReason && (
                <p style={{ margin: '6px 0 0 0', color: '#fbbf24', fontSize: '0.78rem' }}>
                  Fallback activated: {pipelineInsights.fallbackReason}
                </p>
              )}
            </div>
          )}
        </motion.div>

        <motion.div className="glass-panel" whileHover={{ boxShadow: '0 12px 30px rgba(139, 92, 246, 0.2)' }}>
          <h3 style={{ fontSize: '1.4rem', marginBottom: '16px' }}>Technical Data Contract</h3>

          <div style={{ display: 'grid', gap: '12px', marginBottom: '18px' }}>
            <div style={{ background: 'rgba(0,0,0,0.3)', borderRadius: '12px', padding: '14px' }}>
              <p style={{ color: '#06b6d4', fontWeight: 700, marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Gauge size={16} /> Input Parameters
              </p>
              <p style={{ color: '#cbd5e1', fontSize: '0.86rem', lineHeight: 1.6, margin: 0 }}>{domainDoc.inputSchema.join(', ')}</p>
            </div>

            <div style={{ background: 'rgba(0,0,0,0.3)', borderRadius: '12px', padding: '14px' }}>
              <p style={{ color: '#10b981', fontWeight: 700, marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Workflow size={16} /> Allocation Outputs
              </p>
              <p style={{ color: '#cbd5e1', fontSize: '0.86rem', lineHeight: 1.6, margin: 0 }}>{domainDoc.outputSchema.join(', ')}</p>
            </div>
          </div>

          <div style={{ background: 'rgba(0,0,0,0.35)', borderRadius: '12px', padding: '14px', marginBottom: '16px' }}>
            <p style={{ margin: '0 0 8px 0', color: '#f8fafc', fontWeight: 700 }}>Reference CSV Template</p>
            <pre style={{ margin: 0, color: '#7dd3fc', fontSize: '0.82rem', overflowX: 'auto' }}>{domainDoc.sampleCsv}</pre>
          </div>

          <input type="file" accept=".csv" ref={fileInputRef} onChange={handleFileUpload} style={{ display: 'none' }} />

          <button
            type="button"
            className="glow-btn"
            style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
            onClick={() => fileInputRef.current?.click()}
            disabled={loading}
          >
            <UploadCloud size={18} /> Upload Domain CSV
          </button>

          <p style={{ marginTop: '10px', color: '#94a3b8', fontSize: '0.78rem', display: 'flex', gap: '6px', alignItems: 'center' }}>
            <Database size={14} /> Uploaded CSV is validated and retrained using domain-specific feature logic.
          </p>
        </motion.div>
      </div>
    </motion.div>
  );
}

export default DataHub;
