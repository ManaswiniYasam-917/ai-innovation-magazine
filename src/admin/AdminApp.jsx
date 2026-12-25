import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BookOpen,
  FileText,
  Image as ImageIcon,
  LayoutDashboard,
  LogOut,
  Plus,
  Settings,
  Trash2,
  Upload,
  Users,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  Copy,
  Layers,
  ArrowUp,
  ArrowDown,
} from 'lucide-react';
import { adminFetch } from './api';
import { ProjectEditor } from './ProjectEditor';
import { MagazineManageModal } from './MagazineManageModal';
import { MONTHS } from '../data/magazines';

const PUBLIC_READER_URL = 'http://localhost:5173';

export function AdminApp() {
  const [user, setUser] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');

  const [tab, setTab] = useState('dashboard');
  const [dashboard, setDashboard] = useState(null);
  const [magazines, setMagazines] = useState([]);
  const [projects, setProjects] = useState([]);
  const [media, setMedia] = useState([]);
  const [users, setUsers] = useState([]);
  const [activity, setActivity] = useState([]);
  const [settings, setSettings] = useState({});
  const [trashMags, setTrashMags] = useState([]);
  const [trashProjs, setTrashProjs] = useState([]);

  const [editingProjectId, setEditingProjectId] = useState(null);
  const [managingMagId, setManagingMagId] = useState(null);
  const [dragMagIdx, setDragMagIdx] = useState(null);
  const [importReview, setImportReview] = useState(null); // { parsed, report, targetMagId }
  const [newMagModal, setNewMagModal] = useState(false);
  const [newMagForm, setNewMagForm] = useState({ name: 'AI Innovation', month: 'February', year: new Date().getFullYear() + 1 });
  const [deleteConfirmMag, setDeleteConfirmMag] = useState(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [urlTestResult, setUrlTestResult] = useState(null);
  const [toast, setToast] = useState('');

  const showToast = (msg) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 2800);
  };

  useEffect(() => {
    adminFetch('/api/admin/auth/me')
      .then((d) => setUser(d.user))
      .catch(() => setUser(null))
      .finally(() => setAuthChecked(true));
  }, []);

  const loadAll = useCallback(async () => {
    if (!user) return;
    try {
      const [dRes, mRes, pRes, medRes, sRes, aRes, tmRes, tpRes] = await Promise.all([
        adminFetch('/api/admin/dashboard'),
        adminFetch('/api/admin/magazines'),
        adminFetch('/api/admin/projects'),
        adminFetch('/api/admin/media'),
        adminFetch('/api/admin/settings'),
        adminFetch('/api/admin/activity'),
        adminFetch('/api/admin/magazines?trash=1'),
        adminFetch('/api/admin/projects?trash=1'),
      ]);
      setDashboard(dRes);
      setMagazines(mRes.magazines || []);
      setProjects(pRes.projects || []);
      setMedia(medRes.media || []);
      setSettings(sRes || {});
      setActivity(aRes.activity || []);
      setTrashMags(tmRes.magazines || []);
      setTrashProjs(tpRes.projects || []);
      if (user.role === 'Admin') {
        const uRes = await adminFetch('/api/admin/users');
        setUsers(uRes.users || []);
      }
    } catch {
      // ignore transient error
    }
  }, [user]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoginError('');
    try {
      const d = await adminFetch('/api/admin/auth/login', {
        method: 'POST',
        body: { email, password },
      });
      setUser(d.user);
    } catch (err) {
      setLoginError(err.message || 'Login failed');
    }
  };

  const handleLogout = async () => {
    await adminFetch('/api/admin/auth/logout', { method: 'POST' });
    setUser(null);
  };

  const handleParseDoc = async (file, targetMagId = '') => {
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    try {
      const res = await adminFetch('/api/admin/projects/parse-docx', { method: 'POST', body: fd });
      setImportReview({ parsed: res.parsed, report: res.report, targetMagId: targetMagId || magazines[0]?.id || '' });
    } catch (err) {
      showToast(err.message || 'Failed to parse file');
    }
  };

  const handleConfirmImport = async () => {
    if (!importReview) return;
    try {
      const res = await adminFetch('/api/admin/projects', {
        method: 'POST',
        body: {
          ...importReview.parsed,
          magazineId: importReview.targetMagId || null,
        },
      });
      setImportReview(null);
      showToast(`Imported "${res.project.title}" successfully!`);
      await loadAll();
    } catch (err) {
      showToast(err.message || 'Import save failed');
    }
  };

  if (!authChecked) {
    return <div className="min-h-screen flex items-center justify-center text-slate-500 text-sm">Checking session...</div>;
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
        <form onSubmit={handleLogin} className="w-full max-w-sm rounded-2xl bg-white p-7 shadow-xl border border-slate-200 space-y-4">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#F26522]">
              Dr. RVR NRI Institute of Technology
            </div>
            <h1 className="text-2xl font-bold text-[#1F2A44] mt-1" style={{ fontFamily: "Cambria, Georgia, serif" }}>
              Magazine Admin Panel
            </h1>
            <p className="text-xs text-slate-500 mt-1">Sign in to manage magazines, chapters & publishing.</p>
          </div>
          {loginError && (
            <div className="rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs p-2.5">
              {loginError}
            </div>
          )}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@rvrnriuniversity.edu.in"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm outline-none focus:border-[#F26522]"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Password</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm outline-none focus:border-[#F26522]"
            />
          </div>
          <button
            type="submit"
            className="w-full rounded-xl bg-[#F26522] hover:bg-[#d85418] text-white font-bold text-sm py-2.5 transition-colors"
          >
            Sign In
          </button>
        </form>
      </div>
    );
  }

  if (editingProjectId) {
    return (
      <ProjectEditor
        projectId={editingProjectId}
        userRole={user.role}
        globalSettings={settings}
        onBack={() => {
          setEditingProjectId(null);
          loadAll();
        }}
      />
    );
  }

  const navItems = [
    ['dashboard', 'Dashboard', LayoutDashboard],
    ['magazines', 'Magazines', BookOpen],
    ['projects', 'Projects', FileText],
    ['media', 'Media Library', ImageIcon],
    ['settings', 'Templates & Settings', Settings],
    ['users', 'Users', Users],
    ['trash', 'Trash', Trash2],
    ['activity', 'Activity Log', Activity],
  ];

  return (
    <div className="min-h-screen flex bg-slate-100">
      {/* Sidebar */}
      <aside className="w-60 shrink-0 bg-[#1F2A44] text-white flex flex-col">
        <div className="p-5 border-b border-white/10">
          <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-orange-400">Admin Console</div>
          <div className="text-lg font-bold mt-0.5" style={{ fontFamily: "Cambria, Georgia, serif" }}>
            AI Innovation
          </div>
        </div>
        <nav className="flex-1 p-3 space-y-1">
          {navItems.map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors ${
                tab === id ? 'bg-[#F26522] text-white' : 'text-slate-300 hover:bg-white/10'
              }`}
            >
              <Icon className="w-4 h-4" />
              {label}
            </button>
          ))}
        </nav>
        <div className="p-4 border-t border-white/10 text-xs">
          <div className="font-bold truncate">{user.name}</div>
          <div className="text-slate-400 text-[10px]">{user.role} · {user.email}</div>
          <button
            type="button"
            onClick={handleLogout}
            className="mt-3 w-full inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold"
          >
            <LogOut className="w-3.5 h-3.5" /> Logout
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto p-7">
        {tab === 'dashboard' && dashboard && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="text-2xl font-bold text-slate-900">Dashboard</h2>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setNewMagModal(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#F26522] text-white text-xs font-bold"
                >
                  <Plus className="w-4 h-4" /> New Magazine
                </button>
                <label className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 text-white text-xs font-bold cursor-pointer">
                  <Upload className="w-4 h-4" /> Import Project
                  <input
                    type="file"
                    accept=".docx,.pdf"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleParseDoc(f);
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                ['Magazines', dashboard.counts.totalMagazines, 'text-[#1F2A44]'],
                ['Published', dashboard.counts.publishedMagazines, 'text-emerald-600'],
                ['Drafts', dashboard.counts.draftMagazines, 'text-amber-600'],
                ['Projects', dashboard.counts.totalProjects, 'text-[#F26522]'],
              ].map(([lbl, val, cls]) => (
                <div key={lbl} className="rounded-xl bg-white border border-slate-200 p-4">
                  <div className="text-xs font-semibold text-slate-500">{lbl}</div>
                  <div className={`text-3xl font-bold mt-1 ${cls}`}>{val}</div>
                </div>
              ))}
            </div>
            <div className="rounded-xl bg-white border border-slate-200 p-4">
              <div className="font-bold text-sm mb-3">Recent Activity</div>
              <div className="divide-y divide-slate-100 text-xs">
                {(dashboard.recentActivity || []).map((a) => (
                  <div key={a.id} className="py-2 flex items-center justify-between">
                    <span>
                      <strong className="text-slate-800">{a.user_email}</strong> · {a.action} ({a.entity_type})
                    </span>
                    <span className="text-slate-400">{new Date(a.created_at).toLocaleString()}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === 'magazines' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-2xl font-bold text-slate-900">Magazines</h2>
              <button
                type="button"
                onClick={() => setNewMagModal(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#F26522] text-white text-xs font-bold"
              >
                <Plus className="w-4 h-4" /> New Magazine
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {magazines.map((m, mIdx) => (
                <div
                  key={m.id}
                  draggable
                  onDragStart={() => setDragMagIdx(mIdx)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={async () => {
                    if (dragMagIdx !== null && dragMagIdx !== mIdx) {
                      const next = [...magazines];
                      const [moved] = next.splice(dragMagIdx, 1);
                      next.splice(mIdx, 0, moved);
                      setMagazines(next);
                      await adminFetch('/api/admin/magazines/reorder', {
                        method: 'PUT',
                        body: { orderedIds: next.map((x) => x.id) },
                      });
                      showToast('Reordered magazines in library');
                    }
                    setDragMagIdx(null);
                  }}
                  className="rounded-xl bg-white border border-slate-200 p-4 flex gap-4 cursor-grab active:cursor-grabbing"
                >
                  <img
                    src={m.frontCoverImage || '/images/robot-cover-photo.jpg'}
                    alt={m.name}
                    className="w-24 h-32 rounded-lg object-cover bg-slate-900 shrink-0"
                  />
                  <div className="flex-1 min-w-0 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-1.5">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            m.status === 'Published' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'
                          }`}>
                            {m.status}
                          </span>
                          {m.unpublishedCount > 0 && (
                            <span className="px-2 py-0.5 rounded-full bg-orange-100 text-[#F26522] text-[10px] font-bold">
                              {m.unpublishedCount} Unpublished
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-slate-400">{m.month} {m.year}</span>
                      </div>
                      <h3 className="font-bold text-lg text-slate-900 mt-1 truncate">{m.name}</h3>
                      <div className="text-xs text-slate-500">{m.projectCount} projects · v{m.version}</div>
                    </div>
                    <div className="flex flex-wrap gap-1.5 mt-3">
                      <button
                        type="button"
                        onClick={() => setManagingMagId(m.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#1F2A44] hover:bg-slate-800 text-white text-[11px] font-bold"
                      >
                        <Layers className="w-3 h-3" /> Chapters &amp; Preview
                      </button>
                      <a
                        href={`${PUBLIC_READER_URL}?issue=${encodeURIComponent(m.id)}&preview=${encodeURIComponent(m.previewToken || '')}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-[11px] font-semibold"
                        title="Open preview in new tab"
                      >
                        <ExternalLink className="w-3 h-3" />
                      </a>
                      <button
                        type="button"
                        disabled={mIdx === 0}
                        onClick={async () => {
                          const next = [...magazines];
                          [next[mIdx - 1], next[mIdx]] = [next[mIdx], next[mIdx - 1]];
                          setMagazines(next);
                          await adminFetch('/api/admin/magazines/reorder', {
                            method: 'PUT',
                            body: { orderedIds: next.map((x) => x.id) },
                          });
                        }}
                        className="p-1 rounded bg-slate-100 disabled:opacity-30"
                        title="Move magazine up"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={mIdx >= magazines.length - 1}
                        onClick={async () => {
                          const next = [...magazines];
                          [next[mIdx + 1], next[mIdx]] = [next[mIdx], next[mIdx + 1]];
                          setMagazines(next);
                          await adminFetch('/api/admin/magazines/reorder', {
                            method: 'PUT',
                            body: { orderedIds: next.map((x) => x.id) },
                          });
                        }}
                        className="p-1 rounded bg-slate-100 disabled:opacity-30"
                        title="Move magazine down"
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                      {user.role === 'Admin' && (
                        <button
                          type="button"
                          onClick={async () => {
                            const ep = m.status === 'Published' ? 'unpublish' : 'publish';
                            await adminFetch(`/api/admin/magazines/${m.id}/${ep}`, { method: 'POST' });
                            showToast(ep === 'publish' ? 'Published live!' : 'Unpublished (hidden from reader)');
                            loadAll();
                          }}
                          className={`px-2.5 py-1 rounded text-[11px] font-bold text-white ${
                            m.status === 'Published' ? 'bg-amber-500' : 'bg-emerald-600'
                          }`}
                        >
                          {m.status === 'Published' ? 'Unpublish' : 'Publish'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={async () => {
                          await adminFetch(`/api/admin/magazines/${m.id}/duplicate`, { method: 'POST' });
                          showToast('Magazine duplicated');
                          loadAll();
                        }}
                        className="px-2 py-1 rounded bg-slate-100 text-[11px] font-semibold"
                      >
                        <Copy className="w-3 h-3" />
                      </button>
                      {user.role === 'Admin' && (
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteConfirmMag(m);
                            setDeleteConfirmText('');
                          }}
                          className="px-2 py-1 rounded bg-rose-50 text-rose-600 text-[11px] font-semibold"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'projects' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-2xl font-bold text-slate-900">Projects (Chapters)</h2>
              <label className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#F26522] text-white text-xs font-bold cursor-pointer">
                <Upload className="w-4 h-4" /> Import .docx / .pdf
                <input
                  type="file"
                  accept=".docx,.pdf"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleParseDoc(f);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
            <div className="rounded-xl bg-white border border-slate-200 divide-y divide-slate-100">
              {projects.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-400">
                  No projects yet. Click &ldquo;Import .docx / .pdf&rdquo; to add chapters.
                </div>
              ) : (
                projects.map((p) => (
                  <div key={p.id} className="p-4 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="font-bold text-sm text-slate-900 truncate">{p.title}</div>
                      <div className="text-xs text-slate-500">
                        {p.department} · {p.author || 'No author'} · {p.sections?.length || 0} sections · v{p.version}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setEditingProjectId(p.id)}
                        className="px-3 py-1.5 rounded-lg bg-[#1F2A44] text-white text-xs font-bold"
                      >
                        Edit Sections
                      </button>
                      {user.role === 'Admin' && (
                        <button
                          type="button"
                          onClick={async () => {
                            await adminFetch(`/api/admin/projects/${p.id}`, { method: 'DELETE' });
                            showToast('Moved project to Trash');
                            loadAll();
                          }}
                          className="p-1.5 rounded-lg bg-rose-50 text-rose-600"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {tab === 'media' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-2xl font-bold text-slate-900">Media Library</h2>
              <label className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#F26522] text-white text-xs font-bold cursor-pointer">
                <Upload className="w-4 h-4" /> Upload Image
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const fd = new FormData();
                    fd.append('file', f);
                    await adminFetch('/api/admin/media/upload', { method: 'POST', body: fd });
                    showToast('Image uploaded');
                    loadAll();
                  }}
                />
              </label>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {media.map((m) => (
                <div key={m.id} className="rounded-xl bg-white border border-slate-200 overflow-hidden">
                  <img src={m.url} alt={m.original_name} className="w-full h-32 object-contain bg-slate-50 p-1" />
                  <div className="p-2 text-[10px] flex items-center justify-between gap-1">
                    <span className="truncate font-semibold">{m.original_name}</span>
                    {user.role === 'Admin' && (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await adminFetch(`/api/admin/media/${m.id}`, { method: 'DELETE' });
                            loadAll();
                          } catch (err) {
                            showToast(err.message);
                          }
                        }}
                        className="text-rose-500 hover:text-rose-700"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'settings' && (
          <div className="max-w-xl space-y-4">
            <h2 className="text-2xl font-bold text-slate-900">Templates & Settings</h2>
            <div className="rounded-xl bg-white border border-slate-200 p-5 space-y-3 text-xs">
              <div>
                <label className="block font-bold mb-1">College Name</label>
                <input
                  type="text"
                  value={settings.collegeName || ''}
                  onChange={(e) => setSettings({ ...settings, collegeName: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">Accent Color</label>
                <input
                  type="color"
                  value={settings.accentColor || '#F26522'}
                  onChange={(e) => setSettings({ ...settings, accentColor: e.target.value })}
                  className="h-9 w-20 rounded border border-slate-300"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 space-y-2">
                <label className="block font-bold">Public Website Address (for QR codes &amp; Share links)</label>
                {(!settings.publicBaseUrl && !settings.publicUrlIsConfigured) && (
                  <div className="rounded-lg bg-amber-50 border border-amber-200 p-2.5 text-[11px] text-amber-800">
                    <strong>QR links need a public URL.</strong>{' '}
                    {settings.resolvedPublicBaseUrl
                      ? `In development, auto-detected LAN address: ${settings.resolvedPublicBaseUrl} (works on same Wi-Fi).`
                      : 'Set PUBLIC_BASE_URL in .env or enter your live domain below.'}
                  </div>
                )}
                <div className="flex gap-2">
                  <input
                    type="url"
                    value={settings.publicBaseUrl || ''}
                    onChange={(e) => {
                      setSettings({ ...settings, publicBaseUrl: e.target.value });
                      setUrlTestResult(null);
                    }}
                    placeholder={settings.resolvedPublicBaseUrl || 'https://magazine.rvrnriuniversity.edu.in'}
                    className="flex-1 px-3 py-2 rounded-lg border border-slate-300"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      const target = settings.publicBaseUrl || settings.resolvedPublicBaseUrl || '';
                      const res = await adminFetch('/api/admin/test-public-url', {
                        method: 'POST',
                        body: { url: target },
                      });
                      setUrlTestResult(res);
                    }}
                    className="px-3 py-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 font-bold"
                  >
                    Test link
                  </button>
                </div>
                {urlTestResult && (
                  <div
                    className={`rounded-lg p-2 text-[11px] border ${
                      urlTestResult.ok && !urlTestResult.isLocalOrPrivate
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                        : 'bg-amber-50 border-amber-200 text-amber-800'
                    }`}
                  >
                    {urlTestResult.message}
                  </div>
                )}
              </div>
              {user.role === 'Admin' && (
                <button
                  type="button"
                  onClick={async () => {
                    await adminFetch('/api/admin/settings', { method: 'PUT', body: settings });
                    showToast('Global settings saved & pushed live!');
                  }}
                  className="px-4 py-2 rounded-xl bg-[#F26522] text-white font-bold"
                >
                  Save Settings
                </button>
              )}
            </div>
          </div>
        )}

        {tab === 'users' && (
          <div className="max-w-2xl space-y-4">
            <h2 className="text-2xl font-bold text-slate-900">Users</h2>
            <div className="rounded-xl bg-white border border-slate-200 divide-y divide-slate-100 text-xs">
              {users.map((u) => (
                <div key={u.id} className="p-3.5 flex items-center justify-between">
                  <div>
                    <div className="font-bold">{u.name}</div>
                    <div className="text-slate-500">{u.email}</div>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-slate-100 font-bold">{u.role}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'trash' && (
          <div className="space-y-4">
            <h2 className="text-2xl font-bold text-slate-900">Trash</h2>
            <div className="rounded-xl bg-white border border-slate-200 p-4 space-y-3">
              <div className="font-bold text-xs text-slate-500 uppercase">Deleted Magazines ({trashMags.length})</div>
              {trashMags.map((m) => (
                <div key={m.id} className="flex items-center justify-between text-xs py-1.5 border-b border-slate-100">
                  <span>{m.name} ({m.month} {m.year})</span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        await adminFetch(`/api/admin/magazines/${m.id}/restore`, { method: 'POST' });
                        loadAll();
                      }}
                      className="text-emerald-600 font-bold"
                    >
                      Restore
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await adminFetch(`/api/admin/magazines/${m.id}?forever=1`, { method: 'DELETE' });
                        loadAll();
                      }}
                      className="text-rose-600 font-bold"
                    >
                      Delete forever
                    </button>
                  </div>
                </div>
              ))}
              <div className="font-bold text-xs text-slate-500 uppercase pt-3">Deleted Projects ({trashProjs.length})</div>
              {trashProjs.map((p) => (
                <div key={p.id} className="flex items-center justify-between text-xs py-1.5 border-b border-slate-100">
                  <span>{p.title}</span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        await adminFetch(`/api/admin/projects/${p.id}/restore`, { method: 'POST' });
                        loadAll();
                      }}
                      className="text-emerald-600 font-bold"
                    >
                      Restore
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await adminFetch(`/api/admin/projects/${p.id}?forever=1`, { method: 'DELETE' });
                        loadAll();
                      }}
                      className="text-rose-600 font-bold"
                    >
                      Delete forever
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'activity' && (
          <div className="space-y-4">
            <h2 className="text-2xl font-bold text-slate-900">Activity Log</h2>
            <div className="rounded-xl bg-white border border-slate-200 divide-y divide-slate-100 text-xs">
              {activity.map((a) => (
                <div key={a.id} className="p-3 flex items-center justify-between">
                  <span><strong>{a.user_email}</strong> · {a.action} · {a.entity_type}</span>
                  <span className="text-slate-400">{new Date(a.created_at).toLocaleString()}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>

      {/* New Magazine Modal */}
      {newMagModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4" onClick={() => setNewMagModal(false)}>
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 space-y-3" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-bold text-base">Create New Magazine</h3>
            <input
              type="text"
              value={newMagForm.name}
              onChange={(e) => setNewMagForm({ ...newMagForm, name: e.target.value })}
              placeholder="Magazine Name"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={newMagForm.month}
                onChange={(e) => setNewMagForm({ ...newMagForm, month: e.target.value })}
                className="px-3 py-2 rounded-lg border border-slate-300 text-xs"
              >
                {MONTHS.map((mo) => <option key={mo} value={mo}>{mo}</option>)}
              </select>
              <input
                type="number"
                value={newMagForm.year}
                onChange={(e) => setNewMagForm({ ...newMagForm, year: Number(e.target.value) })}
                className="px-3 py-2 rounded-lg border border-slate-300 text-xs"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setNewMagModal(false)} className="px-3 py-1.5 rounded-lg border text-xs">Cancel</button>
              <button
                type="button"
                onClick={async () => {
                  await adminFetch('/api/admin/magazines', { method: 'POST', body: newMagForm });
                  setNewMagModal(false);
                  showToast('Magazine created as Draft');
                  loadAll();
                }}
                className="px-4 py-1.5 rounded-lg bg-[#F26522] text-white text-xs font-bold"
              >
                Create
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Import Report Review Modal */}
      {importReview && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 space-y-4 shadow-2xl">
            <div className="flex items-center gap-2 text-emerald-600 font-bold text-base">
              <CheckCircle2 className="w-5 h-5" /> Import Report — Review Before Saving
            </div>
            <div className="grid grid-cols-3 gap-2 text-center text-xs">
              {[
                ['Headings', importReview.report.importedCounts.headings],
                ['Paragraphs', importReview.report.importedCounts.paragraphs],
                ['Images', importReview.report.importedCounts.images],
                ['Arrows', importReview.report.importedCounts.arrows],
                ['Tables', importReview.report.importedCounts.tables],
                ['Lists / Flow', (importReview.report.importedCounts.lists || 0) + (importReview.report.importedCounts.flowFigures || 0)],
              ].map(([lbl, cnt]) => (
                <div key={lbl} className="rounded-lg bg-slate-50 border border-slate-200 p-2">
                  <div className="font-bold text-lg text-[#1F2A44]">{cnt}</div>
                  <div className="text-[10px] text-slate-500">{lbl}</div>
                </div>
              ))}
            </div>
            {importReview.report.pageAudit && (
              <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-xs flex items-center justify-between">
                <span className="font-semibold text-slate-700">
                  Layout Check: ~{importReview.report.pageAudit.estimatedPages} page(s)
                </span>
                <span
                  className={`font-bold ${
                    importReview.report.pageAudit.maxNonLastBlankPct > 18 ? 'text-amber-600' : 'text-emerald-600'
                  }`}
                >
                  Max non-last blank: {importReview.report.pageAudit.maxNonLastBlankPct}%
                </span>
              </div>
            )}
            {importReview.report.warnings?.length > 0 && (
              <div className="rounded-lg bg-rose-50 border border-rose-200 p-3 text-xs text-rose-700 space-y-1">
                {importReview.report.warnings.map((w, i) => (
                  <div key={i} className="flex items-start gap-1.5">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{w}</span>
                  </div>
                ))}
              </div>
            )}
            <div>
              <label className="block text-xs font-bold mb-1">Add to Magazine</label>
              <select
                value={importReview.targetMagId}
                onChange={(e) => setImportReview({ ...importReview, targetMagId: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
              >
                <option value="">Unassigned (Library only)</option>
                {magazines.map((m) => (
                  <option key={m.id} value={m.id}>{m.name} — {m.month} {m.year}</option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setImportReview(null)} className="px-3 py-1.5 rounded-lg border text-xs">Cancel</button>
              <button
                type="button"
                onClick={handleConfirmImport}
                className="px-4 py-1.5 rounded-lg bg-[#F26522] text-white text-xs font-bold"
              >
                Confirm & Save Project
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Magazine Confirmation (type name) */}
      {deleteConfirmMag && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 space-y-3">
            <h3 className="font-bold text-rose-600 text-sm">Move Magazine to Trash</h3>
            <p className="text-xs text-slate-600">
              Type <strong>{deleteConfirmMag.name}</strong> to confirm moving it to Trash (restorable for 30 days).
            </p>
            <input
              type="text"
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDeleteConfirmMag(null)} className="px-3 py-1.5 rounded-lg border text-xs">Cancel</button>
              <button
                type="button"
                disabled={deleteConfirmText !== deleteConfirmMag.name}
                onClick={async () => {
                  await adminFetch(`/api/admin/magazines/${deleteConfirmMag.id}`, { method: 'DELETE' });
                  setDeleteConfirmMag(null);
                  showToast('Magazine moved to Trash');
                  loadAll();
                }}
                className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold disabled:opacity-40"
              >
                Move to Trash
              </button>
            </div>
          </div>
        </div>
      )}

      {managingMagId && (
        <MagazineManageModal
          magazineId={managingMagId}
          allProjects={projects}
          globalSettings={settings}
          userRole={user.role}
          onClose={() => setManagingMagId(null)}
          onEditProject={(projId) => {
            setManagingMagId(null);
            setEditingProjectId(projId);
          }}
          onRefreshAll={loadAll}
        />
      )}

      {toast && (
        <div className="fixed bottom-4 right-4 z-50 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}
