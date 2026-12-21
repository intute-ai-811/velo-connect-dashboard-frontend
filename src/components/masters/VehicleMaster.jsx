import { useState, useEffect } from 'react';
import api, { fetchAllPages } from '../../api';
import { Plus, Pencil, Trash2, Truck, AlertCircle } from 'lucide-react';
import AppShell from '../../ui/AppShell';
import { Modal, Field } from './CustomerMaster';

const T = {
  border:    'rgba(34,211,238,0.14)',
  btnGrad:   'linear-gradient(135deg,#0891b2,#22d3ee)',
  accentLine:'linear-gradient(90deg,#22d3ee,#4ade80)',
  text:      'rgba(238,244,255,0.88)',
  textSub:   'rgba(141,155,189,0.4)',
  textMuted: 'rgba(34,211,238,0.22)',
};

const EMPTY = { vehicle_no:'', make:'', model:'', customer_id:'', date_of_deployment:'' };

export default function VehicleMaster({ user, onLogout }) {
  const [vehicles,  setVehicles]  = useState([]);
  const [customers, setCustomers] = useState([]);
  const [loading,   setLoading]   = useState(true);
  const [modal,     setModal]     = useState(null);
  const [form,      setForm]      = useState(EMPTY);
  const [saving,    setSaving]    = useState(false);
  const [error,     setError]     = useState('');
  const [loadError, setLoadError] = useState('');

  async function load() {
    setLoading(true);
    setLoadError('');
    try { const [v,c] = await Promise.all([fetchAllPages('/api/admin/vehicles'),fetchAllPages('/api/admin/customers')]); setVehicles(v); setCustomers(c); }
    catch (e) {
      if (e.response?.status === 401) { onLogout(); return; }
      setLoadError(e.response?.data?.error || 'Could not load vehicles.');
    }
    finally { setLoading(false); }
  }
  useEffect(() => { load(); }, []);

  function openCreate() { setForm(EMPTY); setError(''); setModal('create'); }
  function openEdit(v) { setForm({ vehicle_no:v.vehicle_no, make:v.make||'', model:v.model||'', customer_id:v.customer_id||'', date_of_deployment:v.date_of_deployment?v.date_of_deployment.split('T')[0]:'' }); setError(''); setModal({ vehicle_no:v.vehicle_no }); }

  async function handleSave() {
    setSaving(true); setError('');
    try {
      const payload = { ...form, customer_id:form.customer_id||null };
      modal==='create' ? await api.post('/api/admin/vehicles',payload) : await api.put(`/api/admin/vehicles/${encodeURIComponent(modal.vehicle_no)}`,payload);
      setModal(null); load();
    } catch(e) { setError(e.response?.data?.error||'Save failed'); }
    finally { setSaving(false); }
  }

  async function handleDelete(vehicleNo) {
    if (!confirm('Delete this vehicle? All telemetry data will be removed.')) return;
    try { await api.delete(`/api/admin/vehicles/${encodeURIComponent(vehicleNo)}`); load(); }
    catch(e) { alert(e.response?.data?.error||'Delete failed'); }
  }

  const f = key => val => setForm({...form,[key]:val});
  const COLS = ['Reg. No.','Make / Model','Customer','Deployed',''];

  return (
    <AppShell user={user} onLogout={onLogout}>

      <main style={{ position:'relative', zIndex:1, flex:1, maxWidth:1150, width:'100%', margin:'0 auto', padding:'32px 20px' }}>
        <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:32 }}>
          <div>
            <div style={{ display:'flex', alignItems:'center', gap:12, marginBottom:4 }}>
              <div style={{ width:3, height:22, borderRadius:2, background:T.accentLine }} />
              <h1 style={{ fontSize:22, fontWeight:700, color:T.text, letterSpacing:'-0.02em', margin:0 }}>Vehicle Database</h1>
            </div>
            <p style={{ fontSize:13, color:T.textSub, marginLeft:15 }}>Manage vehicle records and customer assignments</p>
          </div>
          <button onClick={openCreate} style={{ display:'flex', alignItems:'center', gap:8, padding:'10px 18px', borderRadius:12, border:'none', background:T.btnGrad, color:'white', fontSize:13, fontWeight:600, cursor:'pointer', fontFamily:'inherit', boxShadow:'0 4px 16px rgba(34,211,238,0.3)' }}>
            <Plus style={{ width:15,height:15 }}/> Add Vehicle
          </button>
        </div>

        <div style={{ borderRadius:16, overflow:'hidden', border:`1px solid ${T.border}`, background:'rgba(255,255,255,0.045)' }}>
          <div style={{ overflowX:'auto' }}>
            <table style={{ width:'100%', borderCollapse:'collapse' }}>
              <thead>
                <tr style={{ borderBottom:`1px solid ${T.border}`, background:'rgba(34,211,238,0.04)' }}>
                  {COLS.map((c,i) => <th key={i} style={{ padding:'14px 20px', textAlign:i===4?'right':'left', fontSize:10, fontWeight:700, color:T.textMuted, textTransform:'uppercase', letterSpacing:'0.14em', whiteSpace:'nowrap' }}>{c}</th>)}
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={5} style={{ padding:'80px', textAlign:'center' }}>
                    <div style={{ width:28,height:28,border:'2px solid rgba(34,211,238,0.25)',borderTopColor:'#0891b2',borderRadius:'50%',animation:'spin 0.7s linear infinite',margin:'0 auto 12px' }}/>
                    <p style={{ color:T.textSub, fontSize:13 }}>Loading vehicles…</p>
                  </td></tr>
                ) : loadError ? (
                  <tr><td colSpan={5} style={{ padding:'80px', textAlign:'center' }}>
                    <AlertCircle style={{ width:24,height:24,color:'#fda4af',margin:'0 auto 12px' }}/>
                    <p style={{ color:'#fda4af', fontSize:13, margin:'0 0 12px' }}>{loadError}</p>
                    <button onClick={load} style={{ padding:'8px 18px', borderRadius:10, border:`1px solid ${T.border}`, background:'rgba(34,211,238,0.08)', color:T.text, fontSize:12, cursor:'pointer', fontFamily:'inherit' }}>Retry</button>
                  </td></tr>
                ) : vehicles.length===0 ? (
                  <tr><td colSpan={5} style={{ padding:'80px', textAlign:'center' }}>
                    <div style={{ width:48,height:48,borderRadius:14,background:'rgba(34,211,238,0.08)',border:`1px solid ${T.border}`,display:'flex',alignItems:'center',justifyContent:'center',margin:'0 auto 12px' }}>
                      <Truck style={{ width:22,height:22,color:T.textMuted }}/>
                    </div>
                    <p style={{ color:T.textMuted, fontSize:13 }}>No vehicles yet. Add one to get started.</p>
                  </td></tr>
                ) : vehicles.map(v => (
                  <tr key={v.vehicle_no} style={{ borderBottom:`1px solid rgba(34,211,238,0.07)`, transition:'background 0.15s' }}
                    onMouseEnter={e=>(e.currentTarget.style.background='rgba(34,211,238,0.05)')}
                    onMouseLeave={e=>(e.currentTarget.style.background='transparent')}
                  >
                    <td style={{ padding:'13px 20px', fontWeight:600, fontSize:13, color:T.text }}>{v.vehicle_no||'—'}</td>
                    <td style={{ padding:'13px 20px', fontSize:13, color:'rgba(141,155,189,0.6)' }}>{[v.make,v.model].filter(Boolean).join(' ')||'—'}</td>
                    <td style={{ padding:'13px 20px', fontSize:13, color:T.textSub }}>{v.company_name||'—'}</td>
                    <td style={{ padding:'13px 20px', fontSize:12, color:T.textMuted }}>{v.date_of_deployment?new Date(v.date_of_deployment).toLocaleDateString('en-IN'):'—'}</td>
                    <td style={{ padding:'13px 20px', textAlign:'right' }}>
                      <div style={{ display:'flex', alignItems:'center', justifyContent:'flex-end', gap:4 }}>
                        <IBtn icon={Pencil} onClick={()=>openEdit(v)} color="#22d3ee"/>
                        <IBtn icon={Trash2} onClick={()=>handleDelete(v.vehicle_no)} color="#fb7185"/>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </main>


      <Modal open={modal!==null} title={modal==='create'?'Add Vehicle':'Edit Vehicle'} onClose={()=>setModal(null)} onSave={handleSave} saving={saving} error={error}>
        <Field label="Registration No. *" value={form.vehicle_no} onChange={f('vehicle_no')} disabled={modal!=='create'} placeholder="e.g. MH12AB1234"/>
        <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12 }}>
          <Field label="Make"  value={form.make}  onChange={f('make')}/>
          <Field label="Model" value={form.model} onChange={f('model')}/>
        </div>
        <div>
          <label style={{ display:'block', fontSize:10, fontWeight:700, color:'rgba(34,211,238,0.35)', textTransform:'uppercase', letterSpacing:'0.13em', marginBottom:6 }}>Assign to Customer</label>
          <select value={form.customer_id} onChange={e=>f('customer_id')(e.target.value)} style={{ colorScheme:'dark', width:'100%', padding:'10px 14px', borderRadius:10, border:'1px solid rgba(34,211,238,0.18)', background:'rgba(34,211,238,0.06)', color:'rgba(238,244,255,0.88)', fontSize:13, outline:'none', boxSizing:'border-box', fontFamily:'inherit' }}>
            <option value="">— Unassigned —</option>
            {customers.map(c=><option key={c.customer_id} value={c.customer_id}>{c.company_name||c.full_name}</option>)}
          </select>
        </div>
        <div>
          <label style={{ display:'block', fontSize:10, fontWeight:700, color:'rgba(34,211,238,0.35)', textTransform:'uppercase', letterSpacing:'0.13em', marginBottom:6 }}>Date of Deployment</label>
          <input type="date" value={form.date_of_deployment} onChange={e=>f('date_of_deployment')(e.target.value)} style={{ colorScheme:'dark', width:'100%', padding:'10px 14px', borderRadius:10, border:'1px solid rgba(34,211,238,0.18)', background:'rgba(34,211,238,0.06)', color:'rgba(238,244,255,0.88)', fontSize:13, outline:'none', boxSizing:'border-box', fontFamily:'inherit' }}/>
        </div>
      </Modal>
    </AppShell>
  );
}

function IBtn({ icon:Icon, onClick, color }) {
  return (
    <button onClick={onClick} style={{ padding:7, borderRadius:8, background:'transparent', border:'1px solid transparent', cursor:'pointer', display:'flex', transition:'all 0.15s', color:'rgba(34,211,238,0.2)' }}
      onMouseEnter={e=>{ e.currentTarget.style.background=`${color}12`; e.currentTarget.style.borderColor=`${color}30`; e.currentTarget.style.color=color; }}
      onMouseLeave={e=>{ e.currentTarget.style.background='transparent'; e.currentTarget.style.borderColor='transparent'; e.currentTarget.style.color='rgba(34,211,238,0.2)'; }}
    ><Icon style={{ width:14,height:14 }}/></button>
  );
}
