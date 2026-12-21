import { useState, useEffect } from 'react';
import api, { fetchAllPages } from '../../api';
import { Plus, Pencil, Trash2, X, Check, Loader2, AlertCircle, Users } from 'lucide-react';
import AppShell from '../../ui/AppShell';

const T = {
  cardBg:    'rgba(255,255,255,0.045)',
  border:    'rgba(34,211,238,0.14)',
  btnGrad:   'linear-gradient(135deg,#0891b2,#22d3ee)',
  accentLine:'linear-gradient(90deg,#22d3ee,#4ade80)',
  text:      'rgba(238,244,255,0.88)',
  textSub:   'rgba(141,155,189,0.4)',
  textMuted: 'rgba(34,211,238,0.22)',
  inputBg:   'rgba(34,211,238,0.06)',
  inputBdr:  'rgba(34,211,238,0.18)',
};

const EMPTY = { email:'', password:'', full_name:'', company_name:'', phone:'', address:'' };

export default function CustomerMaster({ user, onLogout }) {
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
    try { setCustomers(await fetchAllPages('/api/admin/customers')); }
    catch (e) {
      if (e.response?.status === 401) { onLogout(); return; }
      setLoadError(e.response?.data?.error || 'Could not load customers.');
    }
    finally { setLoading(false); }
  }
  useEffect(() => { load(); }, []);

  function openCreate() { setForm(EMPTY); setError(''); setModal('create'); }
  function openEdit(c) { setForm({ full_name:c.full_name, company_name:c.company_name||'', phone:c.phone||'', address:c.address||'', email:'', password:'' }); setError(''); setModal({ customer_id:c.customer_id }); }

  async function handleSave() {
    setSaving(true); setError('');
    try {
      modal==='create' ? await api.post('/api/admin/customers', form) : await api.put(`/api/admin/customers/${modal.customer_id}`, form);
      setModal(null); load();
    } catch(e) { setError(e.response?.data?.error||'Save failed'); }
    finally { setSaving(false); }
  }

  async function handleDelete(id) {
    if (!confirm('Delete this customer?')) return;
    try { await api.delete(`/api/admin/customers/${id}`); load(); }
    catch(e) { alert(e.response?.data?.error||'Delete failed'); }
  }

  const COLS = ['Name','Email','Company','Phone',''];

  return (
    <AppShell user={user} onLogout={onLogout}>

      <main style={{ position:'relative', zIndex:1, flex:1, maxWidth:1000, width:'100%', margin:'0 auto', padding:'32px 20px' }}>
        <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:32 }}>
          <div>
            <div style={{ display:'flex', alignItems:'center', gap:12, marginBottom:4 }}>
              <div style={{ width:3, height:22, borderRadius:2, background:T.accentLine }} />
              <h1 style={{ fontSize:22, fontWeight:700, color:T.text, letterSpacing:'-0.02em', margin:0 }}>Customer Database</h1>
            </div>
            <p style={{ fontSize:13, color:T.textSub, marginLeft:15 }}>Manage customer accounts and profiles</p>
          </div>
          <button onClick={openCreate} style={{ display:'flex', alignItems:'center', gap:8, padding:'10px 18px', borderRadius:12, border:'none', background:T.btnGrad, color:'white', fontSize:13, fontWeight:600, cursor:'pointer', fontFamily:'inherit', boxShadow:'0 4px 16px rgba(34,211,238,0.3)' }}>
            <Plus style={{ width:15,height:15 }}/> Add Customer
          </button>
        </div>

        <div style={{ borderRadius:16, overflow:'hidden', border:`1px solid ${T.border}`, background:'rgba(255,255,255,0.045)' }}>
          <div style={{ overflowX:'auto' }}>
            <table style={{ width:'100%', borderCollapse:'collapse' }}>
              <thead>
                <tr style={{ borderBottom:`1px solid ${T.border}`, background:'rgba(34,211,238,0.04)' }}>
                  {COLS.map((c,i) => <th key={i} style={{ padding:'14px 20px', textAlign:i===4?'right':'left', fontSize:10, fontWeight:700, color:T.textMuted, textTransform:'uppercase', letterSpacing:'0.14em' }}>{c}</th>)}
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={5} style={{ padding:'80px', textAlign:'center' }}>
                    <Loader2 style={{ width:28,height:28,color:'#0891b2',animation:'spin 0.7s linear infinite',margin:'0 auto 12px' }}/>
                    <p style={{ color:T.textSub, fontSize:13 }}>Loading customers…</p>
                  </td></tr>
                ) : loadError ? (
                  <tr><td colSpan={5} style={{ padding:'80px', textAlign:'center' }}>
                    <AlertCircle style={{ width:24,height:24,color:'#fda4af',margin:'0 auto 12px' }}/>
                    <p style={{ color:'#fda4af', fontSize:13, margin:'0 0 12px' }}>{loadError}</p>
                    <button onClick={load} style={{ padding:'8px 18px', borderRadius:10, border:`1px solid ${T.border}`, background:'rgba(34,211,238,0.08)', color:T.text, fontSize:12, cursor:'pointer', fontFamily:'inherit' }}>Retry</button>
                  </td></tr>
                ) : customers.length===0 ? (
                  <tr><td colSpan={5} style={{ padding:'80px', textAlign:'center' }}>
                    <div style={{ width:48,height:48,borderRadius:14,background:'rgba(34,211,238,0.08)',border:`1px solid ${T.border}`,display:'flex',alignItems:'center',justifyContent:'center',margin:'0 auto 12px' }}>
                      <Users style={{ width:22,height:22,color:T.textMuted }}/>
                    </div>
                    <p style={{ color:T.textMuted, fontSize:13 }}>No customers yet. Add one to get started.</p>
                  </td></tr>
                ) : customers.map(c => (
                  <tr key={c.customer_id} style={{ borderBottom:`1px solid rgba(34,211,238,0.07)`, transition:'background 0.15s' }}
                    onMouseEnter={e=>(e.currentTarget.style.background='rgba(34,211,238,0.05)')}
                    onMouseLeave={e=>(e.currentTarget.style.background='transparent')}
                  >
                    <td style={{ padding:'13px 20px', fontWeight:600, fontSize:13, color:T.text }}>{c.full_name}</td>
                    <td style={{ padding:'13px 20px', fontSize:13, color:T.textSub }}>{c.email}</td>
                    <td style={{ padding:'13px 20px', fontSize:13, color:'rgba(141,155,189,0.6)' }}>{c.company_name||'—'}</td>
                    <td style={{ padding:'13px 20px', fontSize:13, color:T.textSub }}>{c.phone||'—'}</td>
                    <td style={{ padding:'13px 20px', textAlign:'right' }}>
                      <div style={{ display:'flex', alignItems:'center', justifyContent:'flex-end', gap:4 }}>
                        <IconBtn icon={Pencil} onClick={() => openEdit(c)} color="#22d3ee" />
                        <IconBtn icon={Trash2} onClick={() => handleDelete(c.customer_id)} color="#fb7185" />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </main>


      <Modal open={modal!==null} title={modal==='create'?'Add Customer':'Edit Customer'} onClose={()=>setModal(null)} onSave={handleSave} saving={saving} error={error}>
        {modal==='create' && <>
          <Field label="Email *"    value={form.email}    onChange={v=>setForm({...form,email:v})}    type="email" />
          <Field label="Password *" value={form.password} onChange={v=>setForm({...form,password:v})} type="password" />
        </>}
        <Field label="Full Name *"  value={form.full_name}    onChange={v=>setForm({...form,full_name:v})} />
        <Field label="Company Name" value={form.company_name} onChange={v=>setForm({...form,company_name:v})} />
        <Field label="Phone"        value={form.phone}        onChange={v=>setForm({...form,phone:v})} />
        <Field label="Address"      value={form.address}      onChange={v=>setForm({...form,address:v})} />
      </Modal>
    </AppShell>
  );
}

/* ── Shared components ─────────────────────────────────── */
function IconBtn({ icon:Icon, onClick, color }) {
  return (
    <button onClick={onClick} style={{ padding:7, borderRadius:8, background:'transparent', border:`1px solid transparent`, cursor:'pointer', display:'flex', transition:'all 0.15s', color:'rgba(34,211,238,0.2)' }}
      onMouseEnter={e=>{ e.currentTarget.style.background=`${color}12`; e.currentTarget.style.borderColor=`${color}30`; e.currentTarget.style.color=color; }}
      onMouseLeave={e=>{ e.currentTarget.style.background='transparent'; e.currentTarget.style.borderColor='transparent'; e.currentTarget.style.color='rgba(34,211,238,0.2)'; }}
    >
      <Icon style={{ width:14,height:14 }}/>
    </button>
  );
}

export function Modal({ open, title, onClose, onSave, saving, error, children }) {
  if (!open) return null;
  return (
    <div style={{ position:'fixed', inset:0, zIndex:50, display:'flex', alignItems:'center', justifyContent:'center', padding:16 }}>
      <div style={{ position:'absolute', inset:0, background:'rgba(10,16,30,0.75)', backdropFilter:'blur(8px)' }} onClick={onClose} />
      <div style={{ position:'relative', width:'100%', maxWidth:440, background:'rgba(2,5,18,0.98)', border:'1px solid rgba(34,211,238,0.22)', borderRadius:20, overflow:'hidden', boxShadow:'0 32px 80px rgba(0,0,0,0.7)' }}>
        <div style={{ height:2, background:'linear-gradient(90deg,#22d3ee,#4ade80)' }} />
        <div style={{ padding:'24px 28px' }}>
          <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:22 }}>
            <h3 style={{ fontSize:17, fontWeight:700, color:'rgba(238,244,255,0.9)', margin:0 }}>{title}</h3>
            <button onClick={onClose} style={{ background:'none', border:'none', cursor:'pointer', color:'rgba(34,211,238,0.3)', padding:4, display:'flex', borderRadius:6, transition:'color 0.2s' }}
              onMouseEnter={e=>(e.currentTarget.style.color='rgba(238,244,255,0.7)')}
              onMouseLeave={e=>(e.currentTarget.style.color='rgba(34,211,238,0.3)')}
            ><X style={{ width:16,height:16 }}/></button>
          </div>
          <div style={{ display:'flex', flexDirection:'column', gap:14 }}>{children}</div>
          {error && (
            <div style={{ display:'flex', alignItems:'center', gap:8, padding:'10px 14px', borderRadius:10, background:'rgba(251,113,133,0.08)', border:'1px solid rgba(251,113,133,0.2)', marginTop:14 }}>
              <AlertCircle style={{ width:14,height:14,color:'#fda4af',flexShrink:0 }}/>
              <span style={{ color:'#fda4af', fontSize:13 }}>{error}</span>
            </div>
          )}
          <div style={{ display:'flex', gap:10, marginTop:22 }}>
            <button onClick={onClose} style={{ flex:1, padding:'11px', borderRadius:12, border:'1px solid rgba(34,211,238,0.18)', background:'rgba(34,211,238,0.06)', color:'rgba(141,155,189,0.5)', fontSize:13, cursor:'pointer', fontFamily:'inherit', transition:'all 0.2s' }}>Cancel</button>
            <button onClick={onSave} disabled={saving} style={{ flex:1, display:'flex', alignItems:'center', justifyContent:'center', gap:8, padding:'11px', borderRadius:12, border:'none', background:'linear-gradient(135deg,#0891b2,#22d3ee)', color:'white', fontSize:13, fontWeight:600, cursor:'pointer', opacity:saving?0.6:1, fontFamily:'inherit', boxShadow:'0 4px 16px rgba(34,211,238,0.3)' }}>
              {saving ? <Loader2 style={{ width:14,height:14,animation:'spin 0.7s linear infinite' }}/> : <Check style={{ width:14,height:14 }}/>}
              {saving?'Saving…':'Save Changes'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function Field({ label, value, onChange, type='text', disabled=false, placeholder='' }) {
  const [focused, setFocused] = useState(false);
  return (
    <div>
      <label style={{ display:'block', fontSize:10, fontWeight:700, color:'rgba(34,211,238,0.35)', textTransform:'uppercase', letterSpacing:'0.13em', marginBottom:6 }}>{label}</label>
      <input
        type={type} value={value} onChange={e=>onChange(e.target.value)}
        disabled={disabled} placeholder={placeholder}
        onFocus={()=>setFocused(true)} onBlur={()=>setFocused(false)}
        style={{ width:'100%', padding:'10px 14px', borderRadius:10, border:`1px solid ${focused?'rgba(34,211,238,0.45)':'rgba(34,211,238,0.18)'}`, background:focused?'rgba(34,211,238,0.07)':'rgba(34,211,238,0.06)', color:'rgba(238,244,255,0.88)', fontSize:13, outline:'none', boxSizing:'border-box', fontFamily:'inherit', opacity:disabled?0.4:1, transition:'all 0.2s', boxShadow:focused?'0 0 0 3px rgba(34,211,238,0.1)':'none' }}
      />
    </div>
  );
}
