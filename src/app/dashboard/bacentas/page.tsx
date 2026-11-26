'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useAuth } from '@/components/AuthProvider';
import { Plus, X, Trash2, Edit2, Users, FolderTree, ChevronDown, Search, Check, MapPin, User, Layers, Unlink } from 'lucide-react';
import Link from 'next/link';
import { DEMO_MEMBERS } from '@/lib/demo-data';

interface Bacenta {
  id: string;
  name: string;
  leader_name: string | null;
  location: string | null;
  branch_id: string;
  center_name?: string | null;
  created_at: string;
  member_count?: number;
  shepherds?: { id: string; full_name: string }[];
}

interface ShepherdOption {
  id: string;
  full_name: string;
}

const DEMO_BACENTAS: Bacenta[] = [
  { id: 'bac-1', name: 'Bacenta Alpha', leader_name: 'Brother Samuel', location: 'Zone A, Lagos', branch_id: 'demo-branch-001', center_name: null, created_at: '2025-06-01T10:00:00Z', member_count: 4, shepherds: [{ id: 'demo-user-001', full_name: 'Shepherd Samuel' }] },
  { id: 'bac-2', name: 'Bacenta Beta', leader_name: 'Sister Joy', location: 'Zone B, Ikeja', branch_id: 'demo-branch-001', center_name: null, created_at: '2025-06-01T10:00:00Z', member_count: 3, shepherds: [{ id: 'demo-user-002', full_name: 'Shepherd Grace' }] },
  { id: 'bac-3', name: 'Bacenta Omega', leader_name: 'Brother Daniel', location: 'Zone C, Lekki', branch_id: 'demo-branch-001', center_name: null, created_at: '2025-06-01T10:00:00Z', member_count: 3 },
];

export default function BacentasPage() {
  const { profile, isDemo } = useAuth();
  const supabase = createClient();
  const [bacentas, setBacentas] = useState<Bacenta[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [shepherds, setShepherds] = useState<ShepherdOption[]>([]);
  const [form, setForm] = useState({ name: '', leader_name: '', location: '', center_name: '', shepherd_ids: [] as string[] });
  const [selectedCenter, setSelectedCenter] = useState<string>('all');
  const [activeTab, setActiveTab] = useState<'all' | 'centers' | 'standalone'>('all');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [profileBacenta, setProfileBacenta] = useState<Bacenta | null>(null);

  // Combine bacentas into a center state
  const [selectedBacentaIds, setSelectedBacentaIds] = useState<string[]>([]);
  const [showCombineModal, setShowCombineModal] = useState(false);
  const [combineCenterName, setCombineCenterName] = useState('');
  const [combineError, setCombineError] = useState<string | null>(null);
  const [combining, setCombining] = useState(false);

  useEffect(() => {
    if (profile) {
      if (isDemo) {
        setBacentas(DEMO_BACENTAS);
        setShepherds([
          { id: 'demo-user-001', full_name: 'Shepherd Samuel' },
          { id: 'demo-user-002', full_name: 'Shepherd Grace' },
        ]);
        setLoading(false);
      } else {
        fetchBacentas();
        fetchShepherds();
      }
    }
  }, [profile, isDemo]);

  async function fetchShepherds() {
    const { data } = await supabase
      .from('profiles')
      .select('id, full_name')
      .eq('branch_id', profile!.branch_id)
      .eq('role', 'shepherd')
      .order('full_name');
    setShepherds(data || []);
  }

  async function fetchBacentas() {
    const { data } = await supabase
      .from('bacentas')
      .select('*')
      .eq('branch_id', profile!.branch_id)
      .order('name');

    if (data) {
      // Get member counts for each bacenta
      const withCounts = await Promise.all(
        data.map(async (b: Bacenta) => {
          const { count } = await supabase
            .from('members')
            .select('id', { count: 'exact', head: true })
            .eq('branch_id', profile!.branch_id)
            .eq('bacenta', b.name);
          const { data: shepherds, error: shepherdLinksError } = await supabase
            .from('shepherd_bacentas')
            .select('shepherd:profiles(id, full_name)')
            .eq('branch_id', profile!.branch_id)
            .eq('bacenta_id', b.id);
          let linkedShepherds = (shepherds || [])
            .map((row: { shepherd: ShepherdOption | null }) => row.shepherd)
            .filter(Boolean) as ShepherdOption[];

          if (shepherdLinksError) {
            const { data: legacyShepherds } = await supabase
              .from('profiles')
              .select('id, full_name')
              .eq('branch_id', profile!.branch_id)
              .eq('role', 'shepherd')
              .eq('bacenta_id', b.id);
            linkedShepherds = legacyShepherds || [];
          }
          return { ...b, member_count: count || 0, shepherds: linkedShepherds };
        })
      );
      setBacentas(withCounts);
    }
    setLoading(false);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name.trim()) return;
    setSaving(true);
    setFormError(null);

    if (isDemo) {
      const selectedShepherds = shepherds.filter((s) => form.shepherd_ids.includes(s.id));
      const targetCenter = form.center_name.trim() || null;
      if (editingId) {
        setBacentas(prev => prev.map(b => b.id === editingId ? { ...b, name: form.name, leader_name: form.leader_name || null, location: form.location || null, center_name: targetCenter, shepherds: selectedShepherds } : b));
      } else {
        const newBacenta: Bacenta = {
          id: `bac-${Date.now()}`,
          name: form.name,
          leader_name: form.leader_name || null,
          location: form.location || null,
          center_name: targetCenter,
          branch_id: 'demo-branch-001',
          created_at: new Date().toISOString(),
          member_count: 0,
          shepherds: selectedShepherds,
        };
        setBacentas(prev => [...prev, newBacenta]);
      }
      resetForm();
      setSaving(false);
      return;
    }

    const targetCenter = form.center_name.trim() || null;

    if (editingId) {
      const current = bacentas.find((b) => b.id === editingId);
      const { error: updateError } = await supabase.from('bacentas').update({
        name: form.name,
        leader_name: form.leader_name || null,
        location: form.location || null,
        center_name: targetCenter,
      }).eq('id', editingId);

      if (updateError) {
        setFormError(updateError.message);
        setSaving(false);
        return;
      }

      const { error: deleteLinksError } = await supabase.from('shepherd_bacentas').delete().eq('bacenta_id', editingId).eq('branch_id', profile!.branch_id);
      if (deleteLinksError) {
        setFormError(deleteLinksError.message);
        setSaving(false);
        return;
      }

      if (form.shepherd_ids.length > 0) {
        const { error: insertLinksError } = await supabase.from('shepherd_bacentas').insert(form.shepherd_ids.map((shepherdId) => ({
          shepherd_id: shepherdId,
          bacenta_id: editingId,
          branch_id: profile!.branch_id,
        })));
        if (insertLinksError) {
          setFormError(insertLinksError.message);
          setSaving(false);
          return;
        }
      }

      if (current && current.name !== form.name) {
        const results = await Promise.all([
          supabase
            .from('members')
            .update({ bacenta: form.name })
            .eq('branch_id', profile!.branch_id)
            .eq('bacenta', current.name),
          supabase
            .from('first_timers')
            .update({ bacenta: form.name })
            .eq('branch_id', profile!.branch_id)
            .eq('bacenta', current.name),
          supabase
            .from('new_believers')
            .update({ bacenta: form.name })
            .eq('branch_id', profile!.branch_id)
            .eq('bacenta', current.name),
        ]);
        const renameError = results.find((result) => result.error)?.error;
        if (renameError) {
          setFormError(renameError.message);
          setSaving(false);
          return;
        }
      }
    } else {
      const { data: newBacenta, error: insertError } = await supabase.from('bacentas').insert({
        name: form.name,
        leader_name: form.leader_name || null,
        location: form.location || null,
        center_name: targetCenter,
        branch_id: profile!.branch_id,
      }).select('id').single();

      if (insertError) {
        setFormError(insertError.message);
        setSaving(false);
        return;
      }

      if (newBacenta && form.shepherd_ids.length > 0) {
        const { error: insertLinksError } = await supabase.from('shepherd_bacentas').insert(form.shepherd_ids.map((shepherdId) => ({
          shepherd_id: shepherdId,
          bacenta_id: newBacenta.id,
          branch_id: profile!.branch_id,
        })));
        if (insertLinksError) {
          setFormError(insertLinksError.message);
          setSaving(false);
          return;
        }
      }
    }
    resetForm();
    fetchBacentas();
    setSaving(false);
  }

  async function handleDelete(id: string) {
    if (!confirm('Are you sure you want to delete this bacenta?')) return;
    if (isDemo) {
      setBacentas(prev => prev.filter(b => b.id !== id));
      return;
    }
    await supabase.from('bacentas').delete().eq('id', id);
    fetchBacentas();
  }

  function startEdit(bacenta: Bacenta) {
    setEditingId(bacenta.id);
    setForm({
      name: bacenta.name,
      leader_name: bacenta.leader_name || '',
      location: bacenta.location || '',
      center_name: bacenta.center_name || '',
      shepherd_ids: bacenta.shepherds?.map((s) => s.id) || [],
    });
    setShowForm(true);
  }

  function resetForm() {
    setForm({ name: '', leader_name: '', location: '', center_name: '', shepherd_ids: [] });
    setEditingId(null);
    setFormError(null);
    setSaving(false);
    setShowForm(false);
  }

  function toggleShepherd(shepherdId: string) {
    setForm((prev) => ({
      ...prev,
      shepherd_ids: prev.shepherd_ids.includes(shepherdId)
        ? prev.shepherd_ids.filter((id) => id !== shepherdId)
        : [...prev.shepherd_ids, shepherdId],
    }));
  }

  function toggleSelectBacenta(bacentaId: string) {
    setSelectedBacentaIds((prev) =>
      prev.includes(bacentaId) ? prev.filter((id) => id !== bacentaId) : [...prev, bacentaId]
    );
  }

  async function handleCombineIntoCenter(e: React.FormEvent) {
    e.preventDefault();
    const cName = combineCenterName.trim();
    if (!cName) {
      setCombineError('Please enter a name for the Center.');
      return;
    }
    if (selectedBacentaIds.length < 2) {
      setCombineError('Please select at least 2 bacentas to combine into a center.');
      return;
    }
    setCombining(true);
    setCombineError(null);

    if (isDemo) {
      setBacentas((prev) =>
        prev.map((b) => (selectedBacentaIds.includes(b.id) ? { ...b, center_name: cName } : b))
      );
      setSelectedBacentaIds([]);
      setShowCombineModal(false);
      setCombineCenterName('');
      setCombining(false);
      return;
    }

    const { error } = await supabase
      .from('bacentas')
      .update({ center_name: cName })
      .in('id', selectedBacentaIds)
      .eq('branch_id', profile!.branch_id);

    if (error) {
      setCombineError(`Failed to combine bacentas: ${error.message}`);
      setCombining(false);
      return;
    }

    setSelectedBacentaIds([]);
    setShowCombineModal(false);
    setCombineCenterName('');
    setCombining(false);
    fetchBacentas();
  }

  async function handleDissolveCenter(centerName: string) {
    if (!confirm(`Are you sure you want to dissolve "${centerName}"? All bacentas in this center will return to being standalone bacentas.`)) return;

    if (isDemo) {
      setBacentas((prev) =>
        prev.map((b) => (b.center_name === centerName ? { ...b, center_name: null } : b))
      );
      return;
    }

    await supabase
      .from('bacentas')
      .update({ center_name: null })
      .eq('center_name', centerName)
      .eq('branch_id', profile!.branch_id);

    fetchBacentas();
  }

  async function handleRemoveFromCenter(bacentaId: string, bacentaName: string) {
    if (!confirm(`Remove "${bacentaName}" from its center? It will become a standalone bacenta.`)) return;

    if (isDemo) {
      setBacentas((prev) =>
        prev.map((b) => (b.id === bacentaId ? { ...b, center_name: null } : b))
      );
      return;
    }

    await supabase
      .from('bacentas')
      .update({ center_name: null })
      .eq('id', bacentaId)
      .eq('branch_id', profile!.branch_id);

    fetchBacentas();
  }

  const centerGroups = useMemo(() => {
    const map = new Map<string, Bacenta[]>();
    bacentas.forEach((b) => {
      const c = b.center_name?.trim();
      if (c) {
        if (!map.has(c)) map.set(c, []);
        map.get(c)!.push(b);
      }
    });
    return Array.from(map.entries())
      .map(([name, bList]) => ({
        name,
        bacentas: bList,
        totalMembers: bList.reduce((acc, b) => acc + (b.member_count || 0), 0),
        shepherds: Array.from(
          new Map(bList.flatMap((b) => b.shepherds || []).map((s) => [s.id, s])).values()
        ),
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [bacentas]);

  const standaloneBacentas = useMemo(() => {
    return bacentas.filter((b) => !b.center_name?.trim());
  }, [bacentas]);

  const displayedBacentas = useMemo(() => {
    if (activeTab === 'standalone') return standaloneBacentas;
    if (selectedCenter !== 'all') {
      return bacentas.filter(
        (b) => (b.center_name || '').toLowerCase().trim() === selectedCenter.toLowerCase().trim()
      );
    }
    return bacentas;
  }, [bacentas, activeTab, selectedCenter, standaloneBacentas]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-black flex items-center gap-2">
            <span>Bacentas & Centers</span>
          </h1>
          <p className="text-xs sm:text-sm text-gray-500 mt-0.5">
            Every group is a bacenta. Combine multiple bacentas together to form a Center.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => {
              setCombineCenterName('');
              setCombineError(null);
              setShowCombineModal(true);
            }}
            className="w-full sm:w-auto justify-center flex items-center gap-2 px-4 py-2.5 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition font-medium text-sm shadow-xs active:scale-[0.99]"
          >
            <Layers size={18} />
            Combine into Center
          </button>
          <button
            onClick={() => { resetForm(); setShowForm(true); }}
            className="w-full sm:w-auto justify-center flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-orange-400 to-orange-600 text-white rounded-lg hover:from-orange-500 hover:to-orange-700 transition font-medium text-sm shadow-xs active:scale-[0.99]"
          >
            <Plus size={18} />
            Add Bacenta
          </button>
        </div>
      </div>

      {/* Summary Stats */}
      {!loading && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3">
          <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-3 sm:p-4">
            <p className="text-[10px] text-gray-500 uppercase font-medium">Total Bacentas</p>
            <p className="text-xl sm:text-2xl font-bold text-orange-600">{bacentas.length}</p>
          </div>
          <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-3 sm:p-4">
            <p className="text-[10px] text-gray-500 uppercase font-medium">Combined Centers</p>
            <p className="text-xl sm:text-2xl font-bold text-indigo-600">{centerGroups.length}</p>
          </div>
          <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-3 sm:p-4">
            <p className="text-[10px] text-gray-500 uppercase font-medium">In Centers</p>
            <p className="text-xl sm:text-2xl font-bold text-blue-600">{bacentas.length - standaloneBacentas.length}</p>
          </div>
          <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-3 sm:p-4">
            <p className="text-[10px] text-gray-500 uppercase font-medium">Standalone Bacentas</p>
            <p className="text-xl sm:text-2xl font-bold text-gray-700">{standaloneBacentas.length}</p>
          </div>
        </div>
      )}

      {/* View Switcher Tabs */}
      {!loading && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-2">
          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none">
            <button
              onClick={() => { setActiveTab('all'); setSelectedCenter('all'); }}
              className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition shrink-0 ${
                activeTab === 'all' && selectedCenter === 'all'
                  ? 'bg-orange-500 text-white shadow-xs'
                  : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'
              }`}
            >
              All Bacentas ({bacentas.length})
            </button>
            <button
              onClick={() => { setActiveTab('centers'); setSelectedCenter('all'); }}
              className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition shrink-0 flex items-center gap-1.5 ${
                activeTab === 'centers'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'
              }`}
            >
              <Layers size={13} />
              Combined Centers ({centerGroups.length})
            </button>
            <button
              onClick={() => { setActiveTab('standalone'); setSelectedCenter('all'); }}
              className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition shrink-0 ${
                activeTab === 'standalone'
                  ? 'bg-gray-800 text-white shadow-xs'
                  : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'
              }`}
            >
              Standalone Only ({standaloneBacentas.length})
            </button>
          </div>

          {activeTab === 'all' && centerGroups.length > 0 && (
            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-gray-400">Filter by Center:</span>
              <select
                value={selectedCenter}
                onChange={(e) => setSelectedCenter(e.target.value)}
                className="px-2.5 py-1 bg-white border border-gray-200 rounded-md text-xs text-black outline-none focus:ring-1 focus:ring-indigo-500 font-medium"
              >
                <option value="all">All Centers</option>
                {centerGroups.map((c) => (
                  <option key={c.name} value={c.name}>{c.name}</option>
                ))}
              </select>
            </div>
          )}
        </div>
      )}

      {/* Combined Centers View */}
      {activeTab === 'centers' && !loading && (
        <div className="space-y-4">
          {centerGroups.length === 0 ? (
            <div className="bg-white rounded-2xl border-2 border-dashed border-indigo-100 p-8 text-center max-w-lg mx-auto my-6">
              <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto mb-3">
                <Layers size={24} />
              </div>
              <h3 className="font-bold text-black text-base">No Centers Combined Yet</h3>
              <p className="text-xs text-gray-500 mt-1 max-w-sm mx-auto">
                All groups are currently standalone bacentas. Combine 2 or more bacentas together to form a Center and combine their attendance and reporting!
              </p>
              <button
                onClick={() => {
                  setCombineCenterName('');
                  setCombineError(null);
                  setShowCombineModal(true);
                }}
                className="mt-4 px-4 py-2 bg-indigo-600 text-white text-xs font-semibold rounded-lg hover:bg-indigo-700 transition"
              >
                Combine Bacentas Now
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {centerGroups.map((center) => (
                <div
                  key={center.name}
                  className="bg-white rounded-xl shadow-sm border border-indigo-100 p-5 hover:shadow-md transition"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
                        <Layers size={20} />
                      </div>
                      <div>
                        <h3 className="font-bold text-black text-base">{center.name}</h3>
                        <p className="text-xs text-indigo-600 font-medium">
                          {center.bacentas.length} Bacentas combined &middot; {center.totalMembers} total members
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={() => handleDissolveCenter(center.name)}
                      className="px-2.5 py-1 text-xs text-red-600 hover:bg-red-50 border border-red-200 rounded-lg transition font-medium"
                      title="Dissolve this center and make its bacentas standalone"
                    >
                      Dissolve Center
                    </button>
                  </div>

                  <div className="mt-4 pt-3 border-t border-gray-100">
                    <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-wide mb-2">
                      Assigned Bacentas ({center.bacentas.length})
                    </p>
                    <div className="space-y-2">
                      {center.bacentas.map((bac) => (
                        <div
                          key={bac.id}
                          className="flex items-center justify-between p-2.5 bg-gray-50 hover:bg-indigo-50/40 rounded-lg text-xs transition"
                        >
                          <div className="min-w-0">
                            <span className="font-semibold text-black">{bac.name}</span>
                            {bac.leader_name && <span className="text-gray-500 ml-2">Leader: {bac.leader_name}</span>}
                          </div>
                          <div className="flex items-center gap-3 shrink-0">
                            <span className="font-medium text-gray-600">{bac.member_count || 0} members</span>
                            <button
                              onClick={() => handleRemoveFromCenter(bac.id, bac.name)}
                              className="text-gray-400 hover:text-red-600 p-1 rounded hover:bg-white"
                              title="Remove bacenta from center"
                            >
                              <Unlink size={13} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Bacenta Cards View */}
      {activeTab !== 'centers' && (
        loading ? (
          <div className="flex justify-center py-12">
            <div className="w-8 h-8 border-4 border-orange-400 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
            {displayedBacentas.map((bacenta) => {
              const isSelected = selectedBacentaIds.includes(bacenta.id);
              return (
                <div
                  key={bacenta.id}
                  onClick={() => setProfileBacenta(bacenta)}
                  className={`bg-white rounded-xl shadow-sm border p-4 sm:p-5 hover:shadow-md transition cursor-pointer relative ${
                    isSelected ? 'border-indigo-400 ring-2 ring-indigo-200 bg-indigo-50/10' : 'border-gray-100'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 sm:gap-3 min-w-0">
                      <div
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleSelectBacenta(bacenta.id);
                        }}
                        className="pt-0.5 cursor-pointer"
                        title={isSelected ? 'Deselect bacenta' : 'Select bacenta to combine into center'}
                      >
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => {}} // handled by parent div click
                          className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 border-gray-300 accent-indigo-600 cursor-pointer"
                        />
                      </div>
                      <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-orange-100 flex items-center justify-center shrink-0">
                        <FolderTree size={18} className="sm:w-5 sm:h-5 text-orange-600" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-semibold text-black text-sm sm:text-base truncate">{bacenta.name}</h3>
                        {bacenta.center_name ? (
                          <div className="flex items-center gap-1.5 mt-0.5">
                            <span className="inline-flex items-center text-[10px] font-semibold px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-100">
                              Center: {bacenta.center_name}
                            </span>
                          </div>
                        ) : null}
                        {bacenta.leader_name && (
                          <p className="text-xs text-gray-500 truncate mt-1">Leader: {bacenta.leader_name}</p>
                        )}
                        <p className="text-xs text-blue-600 mt-0.5 truncate">
                          Shepherd: {bacenta.shepherds?.map((s) => s.full_name).join(', ') || 'Unassigned'}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={(e) => { e.stopPropagation(); startEdit(bacenta); }}
                        className="p-1.5 text-gray-400 hover:text-orange-600 hover:bg-orange-50 rounded-lg transition"
                        title="Edit"
                      >
                        <Edit2 size={14} />
                      </button>
                      <button
                        onClick={(e) => { e.stopPropagation(); handleDelete(bacenta.id); }}
                        className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition"
                        title="Delete"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                  <div className="mt-3.5 sm:mt-4 flex items-center justify-between text-xs pt-2.5 border-t border-gray-50">
                    {bacenta.location ? (
                      <p className="text-gray-400 truncate max-w-[160px] sm:max-w-[200px]">{bacenta.location}</p>
                    ) : <span />}
                    <div className="flex items-center gap-1 text-gray-600 font-medium ml-auto">
                      <Users size={13} />
                      <span>{bacenta.member_count || 0} members</span>
                    </div>
                  </div>
                </div>
              );
            })}
            {displayedBacentas.length === 0 && (
              <div className="col-span-full text-center py-12 text-gray-400">
                {activeTab === 'standalone' ? 'No standalone bacentas found.' : 'No bacentas found.'}
              </div>
            )}
          </div>
        )
      )}

      {/* Floating Action Bar when bacentas are selected */}
      {selectedBacentaIds.length > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 bg-gray-900 text-white px-5 py-3 rounded-2xl shadow-2xl flex items-center gap-4 animate-in fade-in slide-in-from-bottom-4">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-indigo-500 text-white font-bold text-xs flex items-center justify-center">
              {selectedBacentaIds.length}
            </span>
            <span className="text-sm font-medium">
              bacenta{selectedBacentaIds.length === 1 ? '' : 's'} selected
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                setCombineCenterName('');
                setCombineError(null);
                setShowCombineModal(true);
              }}
              className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold rounded-lg transition shadow-xs"
            >
              Combine into Center
            </button>
            <button
              onClick={() => setSelectedBacentaIds([])}
              className="px-2.5 py-1.5 bg-gray-800 hover:bg-gray-700 text-gray-300 text-xs rounded-lg transition"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {/* Combine Bacentas Modal */}
      {showCombineModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-3 sm:p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[90dvh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between p-5 border-b border-gray-100">
              <div>
                <h2 className="text-lg font-bold text-black flex items-center gap-2">
                  <Layers className="text-indigo-600" size={20} />
                  Combine Bacentas into a Center
                </h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  Select 2 or more bacentas to group their data into a Center
                </p>
              </div>
              <button onClick={() => setShowCombineModal(false)} className="text-gray-400 hover:text-black p-1">
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleCombineIntoCenter} className="flex-1 overflow-y-auto p-5 space-y-4">
              {combineError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                  {combineError}
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Center Name *
                </label>
                <input
                  type="text"
                  required
                  value={combineCenterName}
                  onChange={(e) => setCombineCenterName(e.target.value)}
                  placeholder="e.g. Ago Center, Lekki Center, Island Center"
                  className="w-full px-4 py-2.5 border border-gray-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none text-black text-sm"
                />
                <p className="text-xs text-gray-400 mt-1">This will be the unified center name grouping all selected bacentas.</p>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-sm font-medium text-gray-700">
                    Select Bacentas to Combine ({selectedBacentaIds.length} selected)
                  </label>
                  <div className="flex gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => setSelectedBacentaIds(bacentas.map((b) => b.id))}
                      className="text-indigo-600 hover:underline"
                    >
                      Select All
                    </button>
                    <span className="text-gray-300">|</span>
                    <button
                      type="button"
                      onClick={() => setSelectedBacentaIds([])}
                      className="text-gray-500 hover:underline"
                    >
                      Clear
                    </button>
                  </div>
                </div>

                <div className="max-h-60 overflow-y-auto divide-y divide-gray-100 border border-gray-200 rounded-xl bg-gray-50/50">
                  {bacentas.map((b) => {
                    const isChecked = selectedBacentaIds.includes(b.id);
                    return (
                      <label
                        key={b.id}
                        className={`flex items-center justify-between p-3 cursor-pointer hover:bg-indigo-50/40 transition ${
                          isChecked ? 'bg-indigo-50/60' : ''
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleSelectBacenta(b.id)}
                            className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 border-gray-300 accent-indigo-600"
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-black truncate">{b.name}</p>
                            <div className="flex items-center gap-2 text-xs text-gray-500">
                              {b.leader_name && <span>Leader: {b.leader_name}</span>}
                              <span>&middot;</span>
                              <span>{b.member_count || 0} members</span>
                            </div>
                          </div>
                        </div>
                        {b.center_name ? (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 shrink-0 ml-2">
                            In: {b.center_name}
                          </span>
                        ) : (
                          <span className="text-[10px] text-gray-400 bg-gray-100 px-2 py-0.5 rounded shrink-0 ml-2">
                            Standalone
                          </span>
                        )}
                      </label>
                    );
                  })}
                </div>
                {selectedBacentaIds.length < 2 && (
                  <p className="text-xs text-amber-600 mt-1.5 flex items-center gap-1">
                    <span>⚠️ Select at least 2 bacentas to combine into a center.</span>
                  </p>
                )}
              </div>

              <div className="flex gap-3 pt-3 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setShowCombineModal(false)}
                  className="flex-1 px-4 py-2.5 border border-gray-200 text-gray-700 rounded-lg hover:bg-gray-50 transition font-medium text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={combining || !combineCenterName.trim() || selectedBacentaIds.length < 2}
                  className="flex-1 px-4 py-2.5 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition font-medium text-sm disabled:opacity-50 disabled:cursor-not-allowed shadow-xs"
                >
                  {combining ? 'Combining...' : `Combine ${selectedBacentaIds.length} Bacentas`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Add/Edit Form Modal */}
      {showForm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-3 sm:p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md max-h-[90dvh] overflow-y-auto">
            <div className="flex items-center justify-between p-4 sm:p-6 border-b border-gray-100">
              <h2 className="text-base sm:text-lg font-bold text-black">
                {editingId ? 'Edit Bacenta' : 'Add New Bacenta'}
              </h2>
              <button onClick={resetForm} className="text-gray-400 hover:text-black p-1">
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-3 sm:space-y-4">
              {formError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                  {formError}
                </div>
              )}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Bacenta Name *</label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. Bacenta Grace"
                  className="w-full px-4 py-2.5 border border-gray-200 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent outline-none text-black"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Leader Name</label>
                <input
                  type="text"
                  value={form.leader_name}
                  onChange={(e) => setForm({ ...form, leader_name: e.target.value })}
                  placeholder="e.g. Brother Samuel"
                  className="w-full px-4 py-2.5 border border-gray-200 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent outline-none text-black"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Location</label>
                <input
                  type="text"
                  value={form.location}
                  onChange={(e) => setForm({ ...form, location: e.target.value })}
                  placeholder="e.g. Zone A, Lagos"
                  className="w-full px-4 py-2.5 border border-gray-200 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent outline-none text-black"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Assigned Center <span className="text-gray-400 font-normal">(Optional)</span>
                </label>
                <input
                  type="text"
                  list="center-suggestions"
                  value={form.center_name}
                  onChange={(e) => setForm({ ...form, center_name: e.target.value })}
                  placeholder="Leave empty for standalone bacenta, or enter center"
                  className="w-full px-4 py-2.5 border border-gray-200 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent outline-none text-black text-sm"
                />
                <datalist id="center-suggestions">
                  {centerGroups.map((c) => (
                    <option key={c.name} value={c.name} />
                  ))}
                </datalist>
                <p className="text-xs text-gray-400 mt-1">Bacentas are standalone by default unless combined or assigned to a center.</p>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Assigned Shepherds</label>
                {shepherds.length === 0 ? (
                  <div className="rounded-lg border border-orange-100 bg-orange-50 px-4 py-3 text-sm text-orange-700">
                    Create shepherd accounts before assigning them to this bacenta.
                  </div>
                ) : (
                  <ShepherdMultiSelect
                    shepherds={shepherds}
                    selectedIds={form.shepherd_ids}
                    onToggle={toggleShepherd}
                  />
                )}
                <p className="text-xs text-gray-400 mt-1">A shepherd can be assigned to more than one bacenta.</p>
              </div>
              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={resetForm}
                  className="flex-1 px-4 py-2.5 border border-gray-200 text-gray-700 rounded-lg hover:bg-gray-50 transition font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 px-4 py-2.5 bg-linear-to-r from-orange-400 to-orange-600 text-white rounded-lg hover:from-orange-500 hover:to-orange-700 transition font-medium disabled:opacity-50"
                >
                  {saving ? 'Saving...' : editingId ? 'Update' : 'Create'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bacenta Profile Modal */}
      {profileBacenta && (
        <BacentaProfileModal
          bacenta={profileBacenta}
          branchId={profile!.branch_id}
          isDemo={isDemo}
          onClose={() => setProfileBacenta(null)}
        />
      )}
    </div>
  );
}

interface BacentaMemberRow {
  id: string;
  full_name: string;
  phone_number: string;
  photo_url: string | null;
  status: string;
}

function BacentaProfileModal({
  bacenta, branchId, isDemo, onClose,
}: {
  bacenta: Bacenta;
  branchId: string;
  isDemo: boolean;
  onClose: () => void;
}) {
  const supabase = createClient();
  const [members, setMembers] = useState<BacentaMemberRow[]>([]);
  const [loadingMembers, setLoadingMembers] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      if (isDemo) {
        const demoRows: BacentaMemberRow[] = DEMO_MEMBERS
          .filter((m) => m.bacenta === bacenta.name)
          .map((m) => ({
            id: m.id,
            full_name: m.full_name,
            phone_number: m.phone_number,
            photo_url: m.photo_url,
            status: m.status,
          }));
        if (!cancelled) {
          setMembers(demoRows);
          setLoadingMembers(false);
        }
        return;
      }

      // Regular members only — keeps this count in sync with the card and the
      // Regular Members page.
      const { data } = await supabase
        .from('members')
        .select('id, full_name, phone_number, photo_url, status')
        .eq('branch_id', branchId)
        .eq('bacenta', bacenta.name)
        .order('full_name');

      if (!cancelled) {
        setMembers(data || []);
        setLoadingMembers(false);
      }
    }

    load();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bacenta.id]);

  const statusColors: Record<string, string> = {
    active: 'bg-green-100 text-green-700',
    inactive: 'bg-gray-100 text-gray-700',
    flagged: 'bg-red-100 text-red-700',
  };

  const leaderNames = (bacenta.shepherds || []).map((s) => s.full_name);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4">
      <div className="fixed inset-0 bg-black/50" onClick={onClose} />
      <div className="relative bg-white rounded-xl shadow-xl w-full max-w-lg max-h-[90dvh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="p-4 sm:p-6 border-b border-gray-100">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-orange-100 flex items-center justify-center shrink-0">
                <FolderTree size={22} className="text-orange-600" />
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-bold text-black">{bacenta.name}</h2>
                {bacenta.location && (
                  <p className="text-xs text-gray-500 flex items-center gap-1 mt-0.5">
                    <MapPin size={12} /> {bacenta.location}
                  </p>
                )}
              </div>
            </div>
            <button onClick={onClose} className="text-gray-400 hover:text-black p-1">
              <X size={20} />
            </button>
          </div>
          <div className="mt-3.5 sm:mt-4 grid grid-cols-2 gap-2 sm:gap-3">
            <div className="bg-blue-50 rounded-lg p-2.5 sm:p-3">
              <p className="text-[10px] text-blue-600 uppercase font-semibold flex items-center gap-1">
                <User size={11} /> Leader / Shepherd
              </p>
              <p className="text-xs sm:text-sm font-medium text-black mt-0.5 truncate">
                {leaderNames.length > 0 ? leaderNames.join(', ') : bacenta.leader_name || 'Unassigned'}
              </p>
            </div>
            <div className="bg-orange-50 rounded-lg p-2.5 sm:p-3">
              <p className="text-[10px] text-orange-600 uppercase font-semibold flex items-center gap-1">
                <Users size={11} /> Members
              </p>
              <p className="text-xs sm:text-sm font-medium text-black mt-0.5">
                {loadingMembers ? '...' : members.length}
              </p>
            </div>
          </div>
        </div>

        {/* Member list */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4">
          {loadingMembers ? (
            <div className="flex justify-center py-10">
              <div className="w-7 h-7 border-4 border-orange-400 border-t-transparent rounded-full animate-spin" />
            </div>
          ) : members.length === 0 ? (
            <div className="text-center py-10 text-gray-400 text-sm">No members in this bacenta yet</div>
          ) : (
            <div className="divide-y divide-gray-50">
              {members.map((m) => (
                <Link
                  key={m.id}
                  href={`/dashboard/profile/member/${m.id}`}
                  className="flex items-center justify-between gap-2.5 px-2 py-2 sm:py-2.5 hover:bg-orange-50/50 rounded-lg transition"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-full bg-gradient-to-br from-orange-400 to-orange-600 flex items-center justify-center shrink-0 overflow-hidden">
                      {m.photo_url ? (
                        <img src={m.photo_url} alt={m.full_name} className="w-full h-full object-cover" />
                      ) : (
                        <span className="text-white text-[10px] font-bold">
                          {m.full_name.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2)}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-medium text-black truncate">{m.full_name}</p>
                      <p className="text-[11px] text-gray-500 truncate">{m.phone_number || 'No phone'}</p>
                    </div>
                  </div>
                  <span className={`px-2 py-0.5 rounded-full text-[9px] font-semibold capitalize shrink-0 ${statusColors[m.status] || 'bg-gray-100 text-gray-700'}`}>
                    {m.status}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function ShepherdMultiSelect({
  shepherds,
  selectedIds,
  onToggle,
}: {
  shepherds: ShepherdOption[];
  selectedIds: string[];
  onToggle: (shepherdId: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const selectedShepherds = useMemo(
    () => shepherds.filter((shepherd) => selectedIds.includes(shepherd.id)),
    [shepherds, selectedIds]
  );
  const filteredShepherds = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    if (!normalizedQuery) return shepherds;
    return shepherds.filter((shepherd) => shepherd.full_name.toLowerCase().includes(normalizedQuery));
  }, [query, shepherds]);

  return (
    <div ref={wrapperRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="w-full min-h-12 px-4 py-2.5 border border-gray-200 rounded-lg bg-white text-left flex items-center justify-between gap-3 focus:ring-2 focus:ring-orange-500 focus:border-transparent outline-none"
      >
        <span className={selectedShepherds.length > 0 ? 'text-black' : 'text-gray-500'}>
          {selectedShepherds.length > 0
            ? `${selectedShepherds.length} shepherd${selectedShepherds.length === 1 ? '' : 's'} selected`
            : 'Select shepherds...'}
        </span>
        <ChevronDown size={18} className={`text-gray-400 transition ${open ? 'rotate-180' : ''}`} />
      </button>

      {selectedShepherds.length > 0 && (
        <div className="flex flex-wrap gap-2 mt-2">
          {selectedShepherds.map((shepherd) => (
            <button
              key={shepherd.id}
              type="button"
              onClick={() => onToggle(shepherd.id)}
              className="inline-flex items-center gap-1 rounded-full bg-orange-50 px-2.5 py-1 text-xs font-medium text-orange-700 hover:bg-orange-100"
            >
              {shepherd.full_name}
              <X size={12} />
            </button>
          ))}
        </div>
      )}

      {open && (
        <div className="absolute z-50 mt-2 w-full rounded-lg border border-gray-200 bg-white shadow-lg overflow-hidden">
          <div className="p-2 border-b border-gray-100">
            <div className="relative">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search shepherds..."
                className="w-full pl-9 pr-3 py-2 rounded-md border border-gray-200 text-sm text-black focus:ring-2 focus:ring-orange-500 focus:border-transparent outline-none"
              />
            </div>
          </div>
          <div className="max-h-52 overflow-y-auto py-1">
            {filteredShepherds.map((shepherd) => {
              const selected = selectedIds.includes(shepherd.id);
              return (
                <button
                  key={shepherd.id}
                  type="button"
                  onClick={() => onToggle(shepherd.id)}
                  className="w-full flex items-center justify-between gap-3 px-3 py-2.5 text-sm text-left hover:bg-orange-50"
                >
                  <span className="font-medium text-black">{shepherd.full_name}</span>
                  <span className={`w-5 h-5 rounded border flex items-center justify-center ${selected ? 'bg-orange-500 border-orange-500 text-white' : 'border-gray-300 text-transparent'}`}>
                    <Check size={13} />
                  </span>
                </button>
              );
            })}
            {filteredShepherds.length === 0 && (
              <div className="px-3 py-6 text-center text-sm text-gray-400">No shepherds found</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
