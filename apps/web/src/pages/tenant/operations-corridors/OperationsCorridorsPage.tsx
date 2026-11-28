import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Route, Milestone, MapPin, Truck, Train, Box, Plus, Search,
  RefreshCw, CheckCircle2, ArrowRight, ArrowRightLeft, ArrowLeft, Users, HardHat,
  ChevronRight, Calendar, AlertCircle, Info, X, ShieldCheck, Gauge,
  Activity, Layers, Building2, Package, Sparkles, Trash2, UserCheck,
  Fuel, Navigation, Compass, Sliders, Settings2, ArrowUpRight, Check,
  Warehouse, ArrowUp, ArrowDown, Scale, FileText, Phone, UserPlus,
  Eye, Filter
} from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { apiFetch } from '../../../lib/api';

export interface RouteStop {
  id: string;
  sequenceLetter: string;
  name: string;
  locationType: 'PROJECT_SITE' | 'STOCKYARD' | 'RAIL_TERMINAL' | 'OTHER';
  activity: 'LOADING' | 'UNLOADING';
  // Project Site reference
  worksiteId?: string;
  // Stockyard reference
  stockyardId?: number;
  stockyardCode?: string;
  stockyardLocation?: string;
  plannedMaterial?: string;
  // Rail Terminal reference
  railStationName?: string;
  railTerminalCode?: string;
  // Supervisor assignment
  supervisor?: string;
  supervisorPhone?: string;
  supervisorRole?: string;
  // Travel Leg to Next Stop (Road or Rail)
  transportModeToNext?: 'Road' | 'Rail';
  leadTransporter?: string;
  notes?: string;
}

interface CorridorLeg {
  id: number;
  corridorId: number;
  legSequence: number;
  legName: string;
  originName: string;
  originType: string;
  destinationName: string;
  destinationType: string;
  transportMode: 'Road' | 'Rail' | 'Conveyor' | 'Waterway';
  distanceKm: number;
  estimatedTatHours: number;
  transshipmentRequired: boolean;
  leadTransporter?: string;
  isStockyard?: boolean;
  stockyardId?: number;
  stockyardCode?: string;
  stockyardLocation?: string;
  divisionName?: string;
  plannedMaterial?: string;
  plannedQuantity?: number;
  plannedUnit?: string;
}

interface OperationsCorridor {
  id: number;
  corridorCode: string;
  name: string;
  projectId: string;
  projectName: string;
  projectHead?: string;
  siteManager?: string;
  originSupervisor?: string;
  originSupervisorPhone?: string;
  destinationSupervisor?: string;
  destinationSupervisorPhone?: string;
  topologyType: string;
  description: string;
  originSummary: string;
  destinationSummary: string;
  transshipmentHub: string;
  totalDistanceKm: number;
  estimatedCycleTimeHours: number;
  status: string;
  createdAt: string;
  legsCount?: number;
  legs?: CorridorLeg[];
  stopsData?: any;
}

export default function OperationsCorridorsPage() {
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const [corridors, setCorridors] = useState<OperationsCorridor[]>([]);
  const [selectedCorridor, setSelectedCorridor] = useState<OperationsCorridor | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Modals & Notifications
  const [isCreateCorridorOpen, setIsCreateCorridorOpen] = useState(false);
  const [isPreviewModalOpen, setIsPreviewModalOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

  // Studio Lists for Dropdowns
  const [divisionsList, setDivisionsList] = useState<any[]>([]);
  const [projectsList, setProjectsList] = useState<any[]>([]);
  const [worksitesList, setWorksitesList] = useState<any[]>([]);
  const [stockyardsList, setStockyardsList] = useState<any[]>([]);
  const [teamList, setTeamList] = useState<any[]>([]);
  const [submittingBlueprint, setSubmittingBlueprint] = useState(false);

  // Step 1: Project Reference, Division & Corridor Identity
  const [selectedDivisionId, setSelectedDivisionId] = useState<string>('ALL');
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [selectedProjectName, setSelectedProjectName] = useState('');
  const [corridorCode, setCorridorCode] = useState('');
  const [topologyType, setTopologyType] = useState('RELAY_MULTIMODAL');
  const [projectHead, setProjectHead] = useState('');
  const [siteManager, setSiteManager] = useState('');

  // Step 2: Multi-Modal Route Diagram & Configuration
  const [selectedStopId, setSelectedStopId] = useState<string | null>('stop-origin');

  // Dynamic Route Stops: Strictly Start (A) and Stop (B) by default
  const [routeStops, setRouteStops] = useState<RouteStop[]>([
    {
      id: 'stop-origin',
      sequenceLetter: 'A',
      name: 'Project Worksite A (Origin)',
      locationType: 'PROJECT_SITE',
      activity: 'LOADING',
      supervisor: '',
      supervisorPhone: '',
      transportModeToNext: 'Road'
    },
    {
      id: 'stop-destination',
      sequenceLetter: 'B',
      name: 'Project Worksite B (Destination)',
      locationType: 'PROJECT_SITE',
      activity: 'UNLOADING',
      supervisor: '',
      supervisorPhone: ''
    }
  ]);

  // Bulk Supervisor Assignment Modal State
  const [isSupervisorModalOpen, setIsSupervisorModalOpen] = useState(false);
  const [bulkSupervisorName, setBulkSupervisorName] = useState('');
  const [bulkSupervisorPhone, setBulkSupervisorPhone] = useState('');
  const [bulkSelectedStopIds, setBulkSelectedStopIds] = useState<string[]>([]);

  // Table Search & Filter State
  const [corridorSearch, setCorridorSearch] = useState('');
  const [corridorProjectFilter, setCorridorProjectFilter] = useState('ALL');

  // Load existing corridors from database
  const fetchCorridors = async (quiet = false) => {
    if (!quiet) setLoading(true);
    else setRefreshing(true);
    try {
      const res = await apiFetch('/api/tenant/operations-corridors');
      if (res.ok) {
        const data = await res.json();
        setCorridors(data || []);
        if (data && data.length > 0 && !selectedCorridor) {
          selectCorridor(data[0]);
        }
      }
    } catch (err) {
      console.error('Error fetching operations corridors:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const selectCorridor = async (c: OperationsCorridor) => {
    try {
      const res = await apiFetch(`/api/tenant/operations-corridors/${c.id}`);
      if (res.ok) {
        const full = await res.json();
        setSelectedCorridor(full);
      } else {
        setSelectedCorridor(c);
      }
    } catch (_) {
      setSelectedCorridor(c);
    }
  };

  // Load divisions, projects, worksites, stockyards, and team members
  const loadStudioData = async () => {
    try {
      const [divRes, projRes, workRes, yardRes, teamRes] = await Promise.all([
        apiFetch('/api/tenant/divisions').catch(() => null),
        apiFetch('/api/tenant/projects').catch(() => null),
        apiFetch('/api/tenant/worksites').catch(() => null),
        apiFetch('/api/tenant/stockyards').catch(() => null),
        apiFetch('/api/tenant/team').catch(() => null)
      ]);

      if (divRes?.ok) {
        const dData = await divRes.json();
        setDivisionsList(Array.isArray(dData) ? dData : []);
      }
      if (projRes?.ok) {
        const pData = await projRes.json();
        const pList = Array.isArray(pData) ? pData : [];
        setProjectsList(pList);
        if (pList.length > 0 && !selectedProjectId) {
          handleProjectSelect(pList[0].project_id || pList[0].id.toString(), pList);
        }
      }
      if (workRes?.ok) {
        const wData = await workRes.json();
        setWorksitesList(Array.isArray(wData) ? wData : []);
      }
      if (yardRes?.ok) {
        const yData = await yardRes.json();
        setStockyardsList(Array.isArray(yData) ? yData : []);
      }
      if (teamRes?.ok) {
        const tData = await teamRes.json();
        setTeamList(Array.isArray(tData) ? tData : []);
      }
    } catch (err) {
      console.error('Error loading master data for corridor studio:', err);
    }
  };

  useEffect(() => {
    fetchCorridors();
    loadStudioData();
  }, []);

  // Filter projects by selected division
  const filteredProjectsList = useMemo(() => {
    if (selectedDivisionId === 'ALL') return projectsList;
    return projectsList.filter(p => {
      const pDivId = String(p.division_id || p.divisionId || p.division || '');
      const pDivName = String(p.division_name || p.divisionName || '').toLowerCase();
      const matchDiv = divisionsList.find(d => String(d.id) === String(selectedDivisionId));
      const matchName = (matchDiv?.name || '').toLowerCase();
      return pDivId === String(selectedDivisionId) || (matchName && pDivName === matchName);
    });
  }, [projectsList, selectedDivisionId, divisionsList]);

  // Filter worksites tied to the selected project & division
  const projectWorksites = useMemo(() => {
    if (!selectedProjectId) return worksitesList;
    const filtered = worksitesList.filter(w => {
      const wPid = String(w.project_id || w.projectId || '');
      const sPid = String(selectedProjectId || '');
      const wPName = String(w.projectName || w.project_name || '').toLowerCase();
      const sPName = String(selectedProjectName || '').toLowerCase();
      return (wPid && wPid === sPid) || (wPName && sPName && wPName === sPName);
    });
    return filtered.length > 0 ? filtered : worksitesList;
  }, [worksitesList, selectedProjectId, selectedProjectName]);

  // Recalibrate letters A, B, C, D, E...
  const recalibrateLetters = (stops: RouteStop[]): RouteStop[] => {
    return stops.map((s, idx) => ({
      ...s,
      sequenceLetter: String.fromCharCode(65 + idx)
    }));
  };

  // Check if active corridor already exists for the selected project
  const existingCorridorForProject = useMemo(() => {
    if (!selectedProjectId) return null;
    return corridors.find(
      c => String(c.projectId) === String(selectedProjectId) ||
           (selectedProjectName && c.projectName && c.projectName.trim().toLowerCase() === selectedProjectName.trim().toLowerCase())
    );
  }, [corridors, selectedProjectId, selectedProjectName]);

  // Dynamic Travel Legs computed directly from routeStops sequence
  const corridorLegsSummary = useMemo(() => {
    const list: Array<{
      legIndex: number;
      legNumber: number;
      fromName: string;
      toName: string;
      mode: 'Road' | 'Rail';
      fromStop: RouteStop;
      toStop: RouteStop;
    }> = [];

    for (let i = 0; i < routeStops.length - 1; i++) {
      const fromStop = routeStops[i];
      const toStop = routeStops[i + 1];
      list.push({
        legIndex: i,
        legNumber: i + 1,
        fromName: fromStop.name || `Location ${fromStop.sequenceLetter}`,
        toName: toStop.name || `Location ${toStop.sequenceLetter}`,
        mode: fromStop.transportModeToNext || 'Road',
        fromStop,
        toStop
      });
    }

    return list;
  }, [routeStops]);

  // Handle Division Selection & Sync Projects/Worksites
  const handleDivisionChange = (divId: string) => {
    setSelectedDivisionId(divId);
    let nextProjList = projectsList;
    if (divId !== 'ALL') {
      const divObj = divisionsList.find(d => String(d.id) === String(divId));
      const divName = (divObj?.name || '').toLowerCase();
      nextProjList = projectsList.filter(p => {
        const pDivId = String(p.division_id || p.divisionId || p.division || '');
        const pDivName = String(p.division_name || p.divisionName || '').toLowerCase();
        return pDivId === String(divId) || (divName && pDivName === divName);
      });
    }

    if (nextProjList.length > 0) {
      handleProjectSelect(nextProjList[0].project_id || nextProjList[0].id.toString(), nextProjList);
    }
  };

  // Handle Project Selection (Project Reference = Corridor Identity)
  const handleProjectSelect = (projId: string, customList?: any[]) => {
    const list = customList || projectsList;
    const found = list.find(p => (p.project_id || p.id.toString()) === projId);
    if (found) {
      const pId = found.project_id || found.id.toString();
      const pName = found.name;
      setSelectedProjectId(pId);
      setSelectedProjectName(pName);

      const pCode = ((pId || 'BIZA').replace(/[^a-zA-Z0-9]/g, '').slice(0, 4) || 'BIZA').toUpperCase().padEnd(4, 'A');
      setCorridorCode(`CORR-${pCode}-0001-280`);

      // Sync Starting Location (A) and Ending Location (B/last) with project worksites
      const tiedWorksites = worksitesList.filter(w => {
        const wPid = String(w.project_id || w.projectId || '');
        const wPName = String(w.projectName || w.project_name || '').toLowerCase();
        return (wPid && wPid === pId) || (wPName && pName && wPName === pName.toLowerCase());
      });

      const startSiteName = tiedWorksites[0]?.name || `${pName} - Origin Site`;
      const endSiteName = (tiedWorksites.length > 1 ? tiedWorksites[1]?.name : tiedWorksites[0]?.name) || `${pName} - Destination Site`;

      setRouteStops(prev => {
        const start = {
          ...prev[0],
          name: startSiteName,
          locationType: 'PROJECT_SITE' as const,
          activity: 'LOADING' as const,
          worksiteId: tiedWorksites[0]?.worksite_id || tiedWorksites[0]?.id?.toString()
        };
        const end = {
          ...prev[prev.length - 1],
          name: endSiteName,
          locationType: 'PROJECT_SITE' as const,
          activity: 'UNLOADING' as const,
          worksiteId: tiedWorksites.length > 1 ? (tiedWorksites[1]?.worksite_id || tiedWorksites[1]?.id?.toString()) : undefined
        };

        if (prev.length <= 2) {
          return recalibrateLetters([start, end]);
        }
        const middle = prev.slice(1, -1);
        return recalibrateLetters([start, ...middle, end]);
      });
    } else {
      setSelectedProjectId(projId);
    }
  };

  // Route Stops CRUD & Manipulation
  const handleUpdateStop = (id: string, updates: Partial<RouteStop>) => {
    setRouteStops(prev => prev.map(s => s.id === id ? { ...s, ...updates } : s));
  };

  // Add Intermediate Stop (Stockyard by default)
  const handleAddStop = (insertAtIndex?: number) => {
    const newId = 'stop-' + Date.now();
    let newStop: RouteStop;

    if (stockyardsList.length > 0) {
      const firstY = stockyardsList[0];
      newStop = {
        id: newId,
        sequenceLetter: '',
        name: firstY.yardName || 'Buffer Stockyard Hub',
        locationType: 'STOCKYARD',
        activity: 'UNLOADING',
        stockyardId: firstY.id,
        stockyardCode: firstY.yardCode || `YRD-${firstY.id}`,
        stockyardLocation: firstY.location || 'Central Stockyard Buffer',
        plannedMaterial: 'Track Ballast 40mm',
        transportModeToNext: 'Road'
      };
    } else {
      newStop = {
        id: newId,
        sequenceLetter: '',
        name: 'Buffer Stockyard Hub',
        locationType: 'STOCKYARD',
        activity: 'UNLOADING',
        transportModeToNext: 'Road'
      };
    }

    setRouteStops(prev => {
      const copy = [...prev];
      if (insertAtIndex !== undefined && insertAtIndex >= 0 && insertAtIndex < copy.length - 1) {
        copy.splice(insertAtIndex + 1, 0, newStop);
      } else {
        copy.splice(Math.max(1, copy.length - 1), 0, newStop);
      }
      return recalibrateLetters(copy);
    });

    setSelectedStopId(newId);
    showToast('New stockyard stop added to route!');
  };

  // Remove intermediate stop
  const handleRemoveStop = (id: string) => {
    const targetIdx = routeStops.findIndex(s => s.id === id);
    if (targetIdx === 0 || targetIdx === routeStops.length - 1) {
      alert('The Starting Location and Ending Location are anchored to the Project and cannot be removed.');
      return;
    }
    setRouteStops(prev => recalibrateLetters(prev.filter(s => s.id !== id)));
    showToast('Intermediate stop removed.');
  };

  // Reorder intermediate stops
  const handleMoveStop = (index: number, direction: 'UP' | 'DOWN') => {
    if (direction === 'UP' && index <= 1) return;
    if (direction === 'DOWN' && index >= routeStops.length - 2) return;

    setRouteStops(prev => {
      const copy = [...prev];
      const targetIdx = direction === 'UP' ? index - 1 : index + 1;
      const temp = copy[index];
      copy[index] = copy[targetIdx];
      copy[targetIdx] = temp;
      return recalibrateLetters(copy);
    });
  };

  // Bulk Supervisor Modal Open
  const handleOpenSupervisorModal = (preselectSupervisor?: string, preselectPhone?: string) => {
    if (preselectSupervisor) {
      setBulkSupervisorName(preselectSupervisor);
      setBulkSupervisorPhone(preselectPhone || '');
    }
    setBulkSelectedStopIds(routeStops.map(s => s.id));
    setIsSupervisorModalOpen(true);
  };

  const handleApplyBulkSupervisor = () => {
    if (!bulkSupervisorName) {
      alert('Please select a supervisor.');
      return;
    }
    setRouteStops(prev => prev.map(s => {
      if (bulkSelectedStopIds.includes(s.id)) {
        return {
          ...s,
          supervisor: bulkSupervisorName,
          supervisorPhone: bulkSupervisorPhone
        };
      }
      return s;
    }));
    setIsSupervisorModalOpen(false);
    showToast(`Assigned ${bulkSupervisorName} to ${bulkSelectedStopIds.length} stops!`);
  };

  // Publish or Save as Draft
  const handlePublishBlueprint = async (isDraft: boolean = false) => {
    if (!isDraft) {
      if (!selectedProjectId) {
        alert('Please select a Project Reference.');
        return;
      }
      if (!routeStops[0]?.name) {
        alert('Please specify a Starting Location.');
        return;
      }
      if (routeStops.length < 2) {
        alert('Please configure at least one Travel Leg and an Ending Location.');
        return;
      }
      if (!routeStops[routeStops.length - 1]?.name) {
        alert('Please specify an Ending Location.');
        return;
      }
    }

    setSubmittingBlueprint(true);
    try {
      const generatedLegs = [];

      for (let i = 0; i < routeStops.length - 1; i++) {
        const curr = routeStops[i];
        const next = routeStops[i + 1];

        generatedLegs.push({
          legSequence: i + 1,
          legName: `Travel Leg ${i + 1}: ${curr.name} to ${next.name}`,
          originName: curr.name,
          originType: curr.locationType,
          destinationName: next.name,
          destinationType: next.locationType,
          transportMode: curr.transportModeToNext || 'Road',
          distanceKm: 0,
          estimatedTatHours: 0,
          transshipmentRequired: next.locationType === 'STOCKYARD',
          leadTransporter: curr.transportModeToNext === 'Rail' ? 'Indian Railways / DFCC' : 'InfraOps Road Fleet',
          isStockyard: next.locationType === 'STOCKYARD' || !!next.stockyardId,
          stockyardId: next.stockyardId || null,
          stockyardCode: next.stockyardCode || null,
          stockyardLocation: next.stockyardLocation || null,
          plannedMaterial: next.plannedMaterial || null,
          plannedQuantity: null,
          plannedUnit: 'MT'
        });
      }

      const startStop = routeStops[0];
      const endStop = routeStops[routeStops.length - 1];
      const finalCorridorName = selectedProjectName || 'Project Operations Route';

      const res = await apiFetch('/api/tenant/operations-corridors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          corridorCode: corridorCode || `CORR-BIZ-${Date.now().toString().slice(-4)}`,
          name: finalCorridorName,
          projectId: selectedProjectId,
          projectName: selectedProjectName,
          projectHead: projectHead,
          siteManager: siteManager,
          originSupervisor: startStop?.supervisor || '',
          originSupervisorPhone: startStop?.supervisorPhone || '',
          destinationSupervisor: endStop?.supervisor || '',
          destinationSupervisorPhone: endStop?.supervisorPhone || '',
          topologyType: topologyType,
          originSummary: startStop?.name || 'Starting Location',
          destinationSummary: endStop?.name || 'Ending Location',
          transshipmentHub: routeStops.slice(1, -1).map(s => s.name).join(' ➔ ') || 'Direct Dispatch Route',
          totalDistanceKm: 0,
          estimatedCycleTimeHours: 0,
          firebaseUid: currentUser?.uid,
          legs: generatedLegs,
          assets: [],
          transportModes: Array.from(new Set(generatedLegs.map(l => l.transportMode).filter(Boolean))),
          stops: routeStops,
          stockyardStops: routeStops.filter(s => s.locationType === 'STOCKYARD' || s.stockyardId),
          status: isDraft ? 'DRAFT' : 'ACTIVE'
        })
      });

      if (res.ok) {
        showToast(isDraft ? 'Transport Route saved as Draft!' : 'Transport Route Blueprint successfully published!');
        setIsCreateCorridorOpen(false);
        fetchCorridors(true);
      } else {
        const errData = await res.json();
        alert('Failed to save route: ' + (errData.error || 'Server error'));
      }
    } catch (err: any) {
      console.error(err);
      alert('Error saving route: ' + err.message);
    } finally {
      setSubmittingBlueprint(false);
    }
  };

  // Filtered corridors list for table
  const filteredCorridors = useMemo(() => {
    return corridors.filter(c => {
      const q = corridorSearch.toLowerCase().trim();
      const matchesSearch = !q ||
        (c.name || '').toLowerCase().includes(q) ||
        (c.corridorCode || '').toLowerCase().includes(q) ||
        (c.projectName || '').toLowerCase().includes(q) ||
        (c.originSummary || '').toLowerCase().includes(q) ||
        (c.destinationSummary || '').toLowerCase().includes(q) ||
        (c.transshipmentHub || '').toLowerCase().includes(q);

      const matchesProject = corridorProjectFilter === 'ALL' || c.projectId === corridorProjectFilter || (c.projectName || '').toLowerCase() === corridorProjectFilter.toLowerCase();
      return matchesSearch && matchesProject;
    });
  }, [corridors, corridorSearch, corridorProjectFilter]);

  return (
    <div className="space-y-6 pb-20 animate-in fade-in duration-200">

      {/* Toast Notification */}
      {toast && (
        <div className="fixed top-5 right-5 z-50 flex items-center gap-2 px-4 py-2.5 bg-slate-900 text-white text-xs font-bold rounded-2xl shadow-xl border border-slate-700 animate-in slide-in-from-top-2">
          <CheckCircle2 size={16} className="text-emerald-400" />
          <span>{toast}</span>
        </div>
      )}

      {/* CORRIDORS DIRECTORY - TABLE VIEW */}
      {!isCreateCorridorOpen && (
        <div className="space-y-5">
          {/* Header Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
            <div>
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-emerald-50 border border-emerald-200 text-[#00705a] flex items-center justify-center">
                  <Compass size={18} />
                </div>
                <h1 className="text-xl font-black text-slate-900 tracking-tight">Operations Corridors & Sketches</h1>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Project-based multi-modal transport routes connecting worksites, stockyards, and rail freight hubs.
              </p>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => fetchCorridors(true)}
                className="p-2 text-slate-600 hover:text-slate-900 border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors cursor-pointer"
                title="Refresh Corridors"
              >
                <RefreshCw size={15} className={refreshing ? 'animate-spin' : ''} />
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsCreateCorridorOpen(true);
                  if (projectsList.length > 0 && !selectedProjectId) {
                    handleProjectSelect(projectsList[0].project_id || projectsList[0].id.toString());
                  }
                }}
                className="flex items-center gap-1.5 px-4 py-2 bg-[#00705a] hover:bg-[#005a48] text-white text-xs font-black uppercase tracking-wider rounded-xl transition-all shadow-sm cursor-pointer"
              >
                <Plus size={15} />
                <span>Design Operations Sketch</span>
              </button>
            </div>
          </div>

          {/* Search & Project Filter Controls */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-col sm:flex-row items-center gap-3">
            <div className="relative flex-1 w-full">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={corridorSearch}
                onChange={e => setCorridorSearch(e.target.value)}
                placeholder="Search by project name, corridor code, worksite, or stockyard..."
                className="w-full pl-9 pr-4 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00705a]/20 focus:border-[#00705a]"
              />
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <Filter className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <select
                value={corridorProjectFilter}
                onChange={e => setCorridorProjectFilter(e.target.value)}
                className="w-full sm:w-64 p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:ring-1 focus:ring-[#00705a]"
              >
                <option value="ALL">All Projects ({projectsList.length})</option>
                {projectsList.map(p => (
                  <option key={p.id} value={p.project_id || p.id.toString()}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Directory Table */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            {loading ? (
              <div className="p-12 text-center text-slate-400 text-xs">Loading corridor directory...</div>
            ) : filteredCorridors.length === 0 ? (
              <div className="p-12 text-center text-slate-400 text-xs space-y-2">
                <Compass className="w-8 h-8 mx-auto text-slate-300" />
                <div className="font-bold text-slate-600">No operations corridors found</div>
                <p className="text-[11px] text-slate-400">Click "Design Operations Sketch" above to create your first transport route.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50/80 text-[10px] uppercase font-black text-slate-500 border-b border-slate-100 tracking-wider">
                    <tr>
                      <th className="p-3.5 pl-5">Project Name (Corridor Identity)</th>
                      <th className="p-3.5">Starting Location</th>
                      <th className="p-3.5">Ending Location</th>
                      <th className="p-3.5">Route Stops</th>
                      <th className="p-3.5">Status</th>
                      <th className="p-3.5 pr-5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                    {filteredCorridors.map(c => {
                      const isSelected = selectedCorridor?.id === c.id;
                      return (
                        <tr
                          key={c.id}
                          onClick={() => selectCorridor(c)}
                          className={`hover:bg-slate-50/80 transition-colors cursor-pointer ${
                            isSelected ? 'bg-emerald-50/40' : ''
                          }`}
                        >
                          <td className="p-3.5 pl-5">
                            <div className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                              <span>{c.name}</span>
                              {isSelected && <span className="w-1.5 h-1.5 rounded-full bg-[#00705a]" />}
                            </div>
                            <div className="text-[10px] font-mono text-[#00705a] font-bold mt-0.5">
                              {c.corridorCode}
                            </div>
                          </td>
                          <td className="p-3.5 text-slate-800 font-semibold truncate max-w-[160px]">
                            {c.originSummary || 'Starting Point'}
                          </td>
                          <td className="p-3.5 text-slate-800 font-semibold truncate max-w-[160px]">
                            {c.destinationSummary || 'Ending Point'}
                          </td>
                          <td className="p-3.5">
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-bold text-[10px]">
                              {c.legsCount || c.legs?.length || 1} Legs
                            </span>
                          </td>
                          <td className="p-3.5">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              c.status === 'DRAFT'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-emerald-100 text-[#00705a]'
                            }`}>
                              {c.status === 'DRAFT' ? 'Draft' : 'Active'}
                            </span>
                          </td>
                          <td className="p-3.5 pr-5 text-right">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                selectCorridor(c);
                                setIsPreviewModalOpen(true);
                              }}
                              className="px-2.5 py-1 text-[11px] font-bold text-[#00705a] hover:bg-emerald-50 rounded-lg transition-colors cursor-pointer"
                            >
                              View Diagram
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* DESIGN OPERATIONS SKETCH STUDIO (CREATION WIZARD - 2 CLEAN STEPS) */}
      {isCreateCorridorOpen && (
        <div className="space-y-6">
          {/* Header Card */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsCreateCorridorOpen(false)}
                  className="p-1 text-slate-400 hover:text-slate-800 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer mr-1"
                  title="Back to Directory"
                >
                  <ArrowLeft size={18} />
                </button>
                <div className="w-8 h-8 rounded-xl bg-emerald-50 border border-emerald-200 text-[#00705a] flex items-center justify-center">
                  <Compass size={18} />
                </div>
                <div>
                  <h1 className="text-lg font-black text-slate-900 tracking-tight">Design Operations Sketch</h1>
                  <p className="text-xs text-slate-500">
                    Project-Based Multi-Modal Transport Route Flowchart & Supervisor Assigner
                  </p>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => handlePublishBlueprint(true)}
                disabled={submittingBlueprint}
                className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-all cursor-pointer"
              >
                Save as Draft
              </button>
              <button
                type="button"
                onClick={() => handlePublishBlueprint(false)}
                disabled={submittingBlueprint}
                className="flex items-center gap-1.5 px-4 py-2 bg-[#00705a] hover:bg-[#005a48] text-white text-xs font-black uppercase tracking-wider rounded-xl transition-all shadow-sm cursor-pointer"
              >
                {submittingBlueprint ? <RefreshCw size={13} className="animate-spin" /> : <CheckCircle2 size={14} />}
                <span>Publish Blueprint</span>
              </button>
            </div>
          </div>

          {/* STEP 1: PROJECT REFERENCE, DIVISION & CORRIDOR IDENTITY */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-slate-900">
                <Building2 size={16} className="text-[#00705a]" />
                <span>Step 1: Project Reference & Corridor Identity</span>
              </div>
              <span className="text-[10px] font-bold text-[#00705a] bg-emerald-50 px-2.5 py-1 rounded-md border border-emerald-200">
                Step 1 of 2
              </span>
            </div>

            {existingCorridorForProject && (
              <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl text-amber-900 text-xs flex items-center justify-between gap-3 font-medium">
                <div className="flex items-center gap-2.5">
                  <AlertCircle className="w-5 h-5 text-amber-600 shrink-0" />
                  <div>
                    <strong className="font-bold text-amber-950">Corridor Blueprint Already Active:</strong> An operations corridor (<strong>{existingCorridorForProject.corridorCode} - {existingCorridorForProject.name}</strong>) is already active for this project.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIsCreateCorridorOpen(false);
                    selectCorridor(existingCorridorForProject);
                  }}
                  className="px-3.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-lg shrink-0 transition-colors cursor-pointer text-xs uppercase tracking-wider"
                >
                  View Existing
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5 text-xs">
              {/* Division Dropdown */}
              <div>
                <label className="font-bold text-slate-700 mb-1.5 block">
                  Operational Division
                </label>
                <select
                  value={selectedDivisionId}
                  onChange={e => handleDivisionChange(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00705a]/20 focus:border-[#00705a] font-semibold text-slate-900"
                >
                  <option value="ALL">All Operational Divisions</option>
                  {divisionsList.map(d => (
                    <option key={d.id} value={d.id}>
                      {d.name} {d.state ? `(${d.state})` : ''}
                    </option>
                  ))}
                </select>
                <span className="text-[10px] text-slate-500 mt-1 block">
                  Filters available projects & worksites.
                </span>
              </div>

              {/* Project Dropdown */}
              <div>
                <label className="font-bold text-slate-700 mb-1.5 block">
                  Project Reference <span className="text-emerald-600">*</span>
                </label>
                <select
                  value={selectedProjectId}
                  onChange={e => handleProjectSelect(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00705a]/20 focus:border-[#00705a] font-semibold text-slate-900"
                >
                  {filteredProjectsList.map(p => {
                    const pVal = p.project_id || p.id.toString();
                    const alreadyExists = corridors.some(
                      c => String(c.projectId) === String(pVal) ||
                           (p.name && c.projectName && c.projectName.trim().toLowerCase() === p.name.trim().toLowerCase())
                    );
                    return (
                      <option key={p.id} value={pVal} disabled={alreadyExists}>
                        {p.project_id ? `[${p.project_id}] ` : ''}{p.name} {alreadyExists ? ' (Active Blueprint Exists)' : ''}
                      </option>
                    );
                  })}
                  {filteredProjectsList.length === 0 && (
                    <option value="">No projects found for selected division</option>
                  )}
                </select>
                <span className="text-[10px] text-slate-500 mt-1 block">
                  Corridor identity is locked to: <strong className="text-slate-800">{selectedProjectName || 'Project Name'}</strong>
                </span>
              </div>

              {/* Corridor Blueprint Code */}
              <div>
                <label className="font-bold text-slate-700 mb-1.5 block">Corridor Blueprint Code</label>
                <input
                  type="text"
                  placeholder="e.g., CORR-BIZA-0001-280"
                  value={corridorCode}
                  onChange={e => setCorridorCode(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00705a]/20 focus:border-[#00705a] font-mono text-[#00705a] font-bold"
                />
                <span className="text-[10px] text-slate-500 mt-1 block">
                  Unique operations blueprint identifier.
                </span>
              </div>
            </div>

            {/* Project Leadership & Supervisory Team */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-3 border-t border-slate-100">
              <div>
                <label className="font-bold text-slate-700 mb-1.5 block text-xs">Project Head / Operations Lead</label>
                <select
                  value={projectHead}
                  onChange={e => setProjectHead(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00705a]/20 focus:border-[#00705a] font-medium text-slate-900 text-xs"
                >
                  <option value="">-- Select Project Head / Lead --</option>
                  {teamList.map((m: any) => (
                    <option key={m.id} value={m.name}>
                      {m.name} ({m.designation || 'Lead'} · {m.mobile || ''})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="font-bold text-slate-700 mb-1.5 block text-xs">Site In-Charge / Manager</label>
                <select
                  value={siteManager}
                  onChange={e => setSiteManager(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00705a]/20 focus:border-[#00705a] font-medium text-slate-900 text-xs"
                >
                  <option value="">-- Select Site Manager --</option>
                  {teamList.map((m: any) => (
                    <option key={m.id} value={m.name}>
                      {m.name} ({m.designation || 'Manager'} · {m.mobile || ''})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* STEP 2: BUILD YOUR ROUTE */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-6">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-slate-900">
                  <Compass size={16} className="text-[#00705a]" />
                  <span>Step 2: Build Your Route (Sequential Flowchart Diagram)</span>
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Starting Location (A) and Ending Location are anchored to the Project. Insert intermediate Stockyards in between.
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                <span className="text-[10px] font-bold text-[#00705a] bg-emerald-50 px-2.5 py-1 rounded-md border border-emerald-200">
                  Step 2 of 2
                </span>

                {/* Supervisor Bulk Action */}
                <button
                  type="button"
                  onClick={() => handleOpenSupervisorModal()}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-[#00705a] border border-emerald-200 rounded-xl text-xs font-bold transition-all cursor-pointer"
                  title="Assign supervisor to all or multiple stops"
                >
                  <UserPlus size={13} />
                  <span>Assign Supervisor</span>
                </button>

                {/* Add Intermediate Stop Action */}
                <button
                  type="button"
                  onClick={() => handleAddStop(undefined)}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-[#00705a] hover:bg-[#005a48] text-white rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer"
                >
                  <Warehouse size={13} />
                  <span>+ Add Intermediate Stockyard</span>
                </button>
              </div>
            </div>

            {/* ROUTE VISUAL FLOWCHART DIAGRAM BANNER (CLEAN ONE-LINE VIEW) */}
            <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                  <Activity size={13} className="text-[#00705a]" />
                  <span>Route Flowchart ({routeStops.length} Locations · {corridorLegsSummary.length} Travel Legs)</span>
                </span>
                <span className="text-[10px] text-slate-400 font-medium hidden sm:inline">Click node to highlight stop</span>
              </div>

              {/* One-Line Flow Layout */}
              <div className="w-full overflow-x-auto pb-1">
                <div className="flex items-center gap-1.5 w-full justify-between min-w-max sm:min-w-0">
                  {routeStops.map((stop, index) => {
                    const isFirst = index === 0;
                    const isLast = index === routeStops.length - 1;
                    const isSelected = stop.id === selectedStopId;

                    return (
                      <React.Fragment key={stop.id}>
                        {/* Compact Node Chip (One-Line Fit) */}
                        <div
                          onClick={() => setSelectedStopId(stop.id)}
                          className={`flex-1 min-w-[130px] max-w-[200px] p-2 rounded-xl border transition-all cursor-pointer ${
                            isSelected
                              ? 'bg-white border-[#00705a] ring-2 ring-[#00705a]/20 shadow-xs'
                              : 'bg-white hover:border-slate-300 border-slate-200'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1 mb-1">
                            <span className={`w-4 h-4 rounded-full text-white font-black text-[9px] flex items-center justify-center font-mono ${
                              isFirst ? 'bg-amber-600' : isLast ? 'bg-indigo-600' : 'bg-[#00705a]'
                            }`}>
                              {stop.sequenceLetter}
                            </span>
                            <span className={`text-[8px] font-extrabold uppercase px-1.5 py-0.2 rounded ${
                              stop.activity === 'LOADING' ? 'bg-amber-50 text-amber-800 border border-amber-200' :
                              'bg-indigo-50 text-indigo-800 border border-indigo-200'
                            }`}>
                              {stop.activity === 'LOADING' ? 'Loading' : 'Unloading'}
                            </span>
                          </div>

                          <div className="font-bold text-[11px] text-slate-900 truncate" title={stop.name}>
                            {stop.name}
                          </div>

                          <div className="text-[9px] text-slate-400 truncate mt-0.5 flex items-center justify-between">
                            <span>{isFirst ? 'Origin Site' : isLast ? 'Destination' : 'Stockyard'}</span>
                            {stop.supervisor && (
                              <span className="text-[#00705a] font-semibold truncate ml-1">{stop.supervisor}</span>
                            )}
                          </div>
                        </div>

                        {/* Inline Connector between Nodes */}
                        {!isLast && (
                          <div className="flex flex-col items-center justify-center shrink-0 px-0.5">
                            <button
                              type="button"
                              onClick={() => {
                                handleUpdateStop(stop.id, {
                                  transportModeToNext: stop.transportModeToNext === 'Rail' ? 'Road' : 'Rail'
                                });
                              }}
                              className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold border transition-all cursor-pointer shadow-2xs ${
                                (stop.transportModeToNext || 'Road') === 'Rail'
                                  ? 'bg-blue-50 text-blue-700 border-blue-300 hover:bg-blue-100'
                                  : 'bg-emerald-50 text-[#00705a] border-emerald-300 hover:bg-emerald-100'
                              }`}
                              title="Click to toggle Road / Rail"
                            >
                              {(stop.transportModeToNext || 'Road') === 'Rail' ? <Train size={10} /> : <Truck size={10} />}
                              <span>{stop.transportModeToNext || 'Road'}</span>
                            </button>

                            <div className="flex items-center my-0.5">
                              <div className={`h-0.5 w-4 ${
                                (stop.transportModeToNext || 'Road') === 'Rail' ? 'border-t-2 border-dashed border-blue-400' : 'bg-emerald-500'
                              }`} />
                              <ArrowRight size={12} className={
                                (stop.transportModeToNext || 'Road') === 'Rail' ? 'text-blue-600' : 'text-emerald-600'
                              } />
                            </div>

                            <button
                              type="button"
                              onClick={() => handleAddStop(index)}
                              className="text-[8px] font-bold text-slate-400 hover:text-[#00705a] hover:bg-white px-1 rounded border border-transparent hover:border-slate-200 cursor-pointer"
                              title="Insert Stop Here"
                            >
                              + Insert
                            </button>
                          </div>
                        )}
                      </React.Fragment>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* VERTICALLY ORDERED STOP-BY-STOP CONFIGURATION (TRANSPORT MODE FIRST ➔ ACTIVITY NEXT ➔ LOCATION ➔ SUPERVISOR) */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black uppercase tracking-wider text-slate-900">
                  Stop-by-Stop Configuration
                </span>
                <span className="text-[11px] text-slate-500">
                  Vertical order: Transportation Mode First ➔ Activity (Load / Unload) ➔ Worksite / Stockyard ➔ Supervisor
                </span>
              </div>

              <div className="space-y-3.5">
                {routeStops.map((stop, index) => {
                  const isFirst = index === 0;
                  const isLast = index === routeStops.length - 1;
                  const isSelected = stop.id === selectedStopId;
                  const nextStop = routeStops[index + 1];

                  return (
                    <div
                      key={stop.id}
                      onClick={() => setSelectedStopId(stop.id)}
                      className={`p-4 rounded-2xl border transition-all cursor-pointer space-y-4 ${
                        isSelected
                          ? 'bg-white border-[#00705a] ring-2 ring-[#00705a]/15 shadow-sm'
                          : 'bg-slate-50/70 hover:bg-white border-slate-200'
                      }`}
                    >
                      {/* Stop Header Line */}
                      <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                        <div className="flex items-center gap-2">
                          <span className={`w-5 h-5 rounded-full text-white font-black text-[10px] flex items-center justify-center font-mono ${
                            isFirst ? 'bg-amber-600' : isLast ? 'bg-indigo-600' : 'bg-[#00705a]'
                          }`}>
                            {stop.sequenceLetter}
                          </span>
                          <span className="text-xs font-bold text-slate-900">
                            {isFirst ? 'Stop A · Starting Project Origin' : isLast ? `Stop ${stop.sequenceLetter} · Ending Project Destination` : `Stop ${stop.sequenceLetter} · Intermediate Stockyard`}
                          </span>
                          {(isFirst || isLast) && (
                            <span className="text-[9px] font-bold px-2 py-0.5 rounded bg-emerald-50 text-[#00705a] border border-emerald-200">
                              Project Anchored
                            </span>
                          )}
                        </div>

                        {!isFirst && !isLast && (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleMoveStop(index, 'UP');
                              }}
                              disabled={index <= 1}
                              className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-20 cursor-pointer"
                              title="Move Up"
                            >
                              <ArrowUp size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleMoveStop(index, 'DOWN');
                              }}
                              disabled={index >= routeStops.length - 2}
                              className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-20 cursor-pointer"
                              title="Move Down"
                            >
                              <ArrowDown size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleRemoveStop(stop.id);
                              }}
                              className="p-1 text-slate-400 hover:text-red-600 cursor-pointer ml-1"
                              title="Remove Stop"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        )}
                      </div>

                      {/* 1. TRANSPORTATION MODE FIRST */}
                      {!isLast && nextStop ? (
                        <div className="space-y-1.5 bg-slate-100/70 p-3 rounded-xl border border-slate-200">
                          <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                            <ArrowRight size={13} className="text-[#00705a]" />
                            <span>Travel Leg: Stop {stop.sequenceLetter} ➔ Stop {nextStop.sequenceLetter}</span>
                          </div>

                          <div>
                            <label className="text-[11px] font-bold text-slate-600 mb-1.5 block">
                              Transportation Mode: <span className="text-emerald-600">*</span>
                            </label>
                            <div className="grid grid-cols-2 gap-2 max-w-sm">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleUpdateStop(stop.id, { transportModeToNext: 'Road' });
                                }}
                                className={`flex items-center justify-center gap-2 py-2 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                                  (stop.transportModeToNext || 'Road').toLowerCase() === 'road'
                                    ? 'bg-[#00705a] text-white shadow-xs'
                                    : 'bg-white border border-slate-200 text-slate-700 hover:text-slate-900'
                                }`}
                              >
                                <Truck size={14} />
                                <span>Road Transport</span>
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleUpdateStop(stop.id, { transportModeToNext: 'Rail' });
                                }}
                                className={`flex items-center justify-center gap-2 py-2 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                                  (stop.transportModeToNext || 'Road').toLowerCase() === 'rail'
                                    ? 'bg-blue-600 text-white shadow-xs'
                                    : 'bg-white border border-slate-200 text-slate-700 hover:text-slate-900'
                                }`}
                              >
                                <Train size={14} />
                                <span>Rail Freight</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="p-2.5 bg-slate-100/60 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 flex items-center gap-2">
                          <CheckCircle2 size={14} className="text-[#00705a]" />
                          <span>Final Destination (Route Terminus)</span>
                        </div>
                      )}

                      {/* 2. ACTIVITY AT THIS LOCATION NEXT (LOADING OR UNLOADING ONLY - TRANSFER REMOVED) */}
                      <div>
                        <label className="text-xs font-bold text-slate-700 mb-1.5 block">
                          Activity at this Location: <span className="text-emerald-600">*</span>
                        </label>
                        <div className="grid grid-cols-2 gap-2 max-w-sm">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleUpdateStop(stop.id, { activity: 'LOADING' });
                            }}
                            className={`py-2 px-3 text-xs font-bold rounded-xl transition-all cursor-pointer border ${
                              stop.activity === 'LOADING'
                                ? 'bg-amber-500 text-white border-amber-600 shadow-xs'
                                : 'bg-white text-slate-700 border-slate-200 hover:text-slate-900'
                            }`}
                          >
                            Loading Location
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleUpdateStop(stop.id, { activity: 'UNLOADING' });
                            }}
                            className={`py-2 px-3 text-xs font-bold rounded-xl transition-all cursor-pointer border ${
                              stop.activity === 'UNLOADING'
                                ? 'bg-indigo-600 text-white border-indigo-700 shadow-xs'
                                : 'bg-white text-slate-700 border-slate-200 hover:text-slate-900'
                            }`}
                          >
                            Unloading Location
                          </button>
                        </div>
                      </div>

                      {/* 3. LOCATION / STOCKYARD DROPDOWN */}
                      <div>
                        <label className="text-xs font-bold text-slate-700 mb-1.5 block">
                          {isFirst
                            ? 'Select Project Starting Worksite *'
                            : isLast
                            ? 'Select Project Ending Worksite *'
                            : 'Select Stockyard *'}
                        </label>

                        {!isFirst && !isLast ? (
                          // Intermediate Stop: Stockyard Dropdown Only
                          <select
                            value={stop.stockyardId || ''}
                            onChange={(e) => {
                              const yId = parseInt(e.target.value, 10);
                              const y = stockyardsList.find(item => item.id === yId);
                              if (y) {
                                handleUpdateStop(stop.id, {
                                  name: y.yardName,
                                  stockyardId: y.id,
                                  stockyardCode: y.yardCode || `YRD-${y.id}`,
                                  stockyardLocation: y.location || 'Central Stockyard Buffer'
                                });
                              }
                            }}
                            className="w-full p-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 font-semibold focus:outline-none focus:ring-1 focus:ring-[#00705a] text-xs"
                          >
                            <option value="">-- Choose Stockyard --</option>
                            {stockyardsList.map(y => (
                              <option key={y.id} value={y.id}>
                                {y.yardName} ({y.yardCode || 'YRD-' + y.id})
                              </option>
                            ))}
                            {stockyardsList.length === 0 && (
                              <option value="1">Central Buffer Stockyard</option>
                            )}
                          </select>
                        ) : projectWorksites.length > 0 ? (
                          // Project Origin / Destination Worksite Dropdown
                          <select
                            value={stop.name}
                            onChange={(e) => handleUpdateStop(stop.id, { name: e.target.value })}
                            className="w-full p-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 font-semibold focus:outline-none focus:ring-1 focus:ring-[#00705a] text-xs"
                          >
                            <option value={stop.name}>{stop.name}</option>
                            {projectWorksites.map(w => (
                              <option key={w.id} value={w.name}>{w.name}</option>
                            ))}
                          </select>
                        ) : (
                          <input
                            type="text"
                            value={stop.name}
                            onChange={(e) => handleUpdateStop(stop.id, { name: e.target.value })}
                            placeholder="Location Name"
                            className="w-full p-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 font-semibold text-xs"
                          />
                        )}
                      </div>

                      {/* 4. RESPONSIBLE SUPERVISOR */}
                      <div>
                        <label className="text-xs font-bold text-slate-700 mb-1.5 flex items-center justify-between">
                          <span className="flex items-center gap-1.5">
                            <UserCheck size={13} className="text-[#00705a]" />
                            <span>Responsible Supervisor for Stop {stop.sequenceLetter}</span>
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenSupervisorModal(stop.supervisor, stop.supervisorPhone);
                            }}
                            className="text-[10px] font-bold text-[#00705a] hover:underline cursor-pointer"
                          >
                            Apply to Multiple Stops
                          </button>
                        </label>
                        <select
                          value={stop.supervisor || ''}
                          onChange={(e) => {
                            const member = teamList.find(m => m.name === e.target.value);
                            handleUpdateStop(stop.id, {
                              supervisor: e.target.value,
                              supervisorPhone: member?.mobile || member?.phone || ''
                            });
                          }}
                          className="w-full p-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 font-semibold text-xs focus:ring-1 focus:ring-[#00705a]"
                        >
                          <option value="">-- Choose Supervisor from Team --</option>
                          {teamList.map((m: any) => (
                            <option key={m.id} value={m.name}>
                              {m.name} ({m.designation || 'Supervisor'} · {m.mobile || 'No Mobile'})
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* FOOTER ACTION BAR */}
          <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-4">
            <button
              type="button"
              onClick={() => setIsPreviewModalOpen(true)}
              className="flex items-center gap-1.5 px-4 py-2.5 font-bold text-slate-700 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition-colors border border-slate-200 cursor-pointer text-xs uppercase tracking-wider"
            >
              <Eye size={14} className="text-[#00705a]" />
              <span>Corridor Diagram Preview</span>
            </button>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setIsCreateCorridorOpen(false)}
                className="px-4 py-2.5 font-bold text-slate-500 hover:text-slate-800 text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handlePublishBlueprint(true)}
                disabled={submittingBlueprint}
                className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-xl transition-all cursor-pointer"
              >
                Save as Draft
              </button>
              <button
                type="button"
                onClick={() => handlePublishBlueprint(false)}
                disabled={submittingBlueprint}
                className="flex items-center gap-2 px-6 py-2.5 bg-[#00705a] hover:bg-[#005a48] text-white text-xs font-black uppercase tracking-wider rounded-xl transition-all shadow-sm cursor-pointer"
              >
                {submittingBlueprint ? <RefreshCw size={14} className="animate-spin" /> : <CheckCircle2 size={15} />}
                <span>Publish Transport Route Blueprint</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SUPERVISOR BULK ASSIGNMENT MODAL */}
      {isSupervisorModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-md p-6 space-y-4 animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <UserCheck size={18} className="text-[#00705a]" />
                <h3 className="text-base font-black text-slate-900">Assign Supervisor to Stops</h3>
              </div>
              <button onClick={() => setIsSupervisorModalOpen(false)} className="p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer">
                <X size={18} />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-slate-700 mb-1.5 block">
                  Select Responsible Supervisor
                </label>
                <select
                  value={bulkSupervisorName}
                  onChange={e => {
                    const chosen = teamList.find(m => m.name === e.target.value);
                    setBulkSupervisorName(e.target.value);
                    setBulkSupervisorPhone(chosen?.mobile || chosen?.phone || '');
                  }}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 font-semibold focus:outline-none focus:ring-1 focus:ring-[#00705a]"
                >
                  <option value="">-- Choose Supervisor from Team Directory --</option>
                  {teamList.map((m: any) => (
                    <option key={m.id} value={m.name}>
                      {m.name} ({m.designation || 'Supervisor'} · {m.mobile || 'No Mobile'})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="font-bold text-slate-700">Apply to Stops:</label>
                  <button
                    type="button"
                    onClick={() => {
                      if (bulkSelectedStopIds.length === routeStops.length) {
                        setBulkSelectedStopIds([]);
                      } else {
                        setBulkSelectedStopIds(routeStops.map(s => s.id));
                      }
                    }}
                    className="text-[11px] font-bold text-[#00705a] hover:underline cursor-pointer"
                  >
                    {bulkSelectedStopIds.length === routeStops.length ? 'Deselect All' : 'Select All Stops'}
                  </button>
                </div>

                <div className="space-y-1.5 max-h-48 overflow-y-auto p-2 bg-slate-50 rounded-xl border border-slate-200">
                  {routeStops.map(s => (
                    <label key={s.id} className="flex items-center gap-2 p-1.5 hover:bg-white rounded-lg cursor-pointer transition-colors">
                      <input
                        type="checkbox"
                        checked={bulkSelectedStopIds.includes(s.id)}
                        onChange={e => {
                          if (e.target.checked) {
                            setBulkSelectedStopIds([...bulkSelectedStopIds, s.id]);
                          } else {
                            setBulkSelectedStopIds(bulkSelectedStopIds.filter(id => id !== s.id));
                          }
                        }}
                        className="rounded text-[#00705a] focus:ring-[#00705a]"
                      />
                      <span className="w-5 font-black text-[#00705a] font-mono">{s.sequenceLetter}.</span>
                      <span className="font-semibold text-slate-800 truncate">{s.name}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsSupervisorModalOpen(false)}
                className="px-4 py-2 text-slate-600 hover:text-slate-900 font-bold text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleApplyBulkSupervisor}
                className="px-4 py-2 bg-[#00705a] hover:bg-[#005a48] text-white text-xs font-bold rounded-xl shadow-xs cursor-pointer"
              >
                Apply to {bulkSelectedStopIds.length} Stops
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PREVIEW MODAL - CLEAN DIAGRAM PREVIEW */}
      {isPreviewModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-4xl p-6 space-y-4 animate-in zoom-in-95 duration-150 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-black text-slate-900">
                  Transport Route Diagram: {isCreateCorridorOpen ? (selectedProjectName || 'Route Draft') : (selectedCorridor?.name || 'Corridor')}
                </h3>
                <p className="text-[11px] text-slate-500">
                  {routeStops.length} Connected Locations · {corridorLegsSummary.length} Travel Legs
                </p>
              </div>
              <button onClick={() => setIsPreviewModalOpen(false)} className="p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer">
                <X size={18} />
              </button>
            </div>

            {/* Visual Diagram in Preview */}
            <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200 overflow-x-auto">
              <div className="flex items-center gap-2 min-w-max py-1">
                {routeStops.map((stop, i) => (
                  <React.Fragment key={stop.id}>
                    <div className="p-2.5 bg-white rounded-xl border border-slate-200 shadow-xs min-w-[140px] space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="w-4 h-4 rounded-full bg-[#00705a] text-white font-black text-[9px] flex items-center justify-center font-mono">
                          {stop.sequenceLetter}
                        </span>
                        <span className="text-[8px] font-bold text-slate-500 uppercase">
                          {stop.activity === 'LOADING' ? 'Loading' : 'Unloading'}
                        </span>
                      </div>
                      <div className="font-bold text-xs text-slate-900 truncate">{stop.name}</div>
                      <div className="text-[10px] text-slate-500 truncate">{stop.locationType.replace('_', ' ')}</div>
                      {stop.supervisor && (
                        <div className="text-[10px] text-slate-600 truncate flex items-center gap-1 pt-1 border-t border-slate-100">
                          <UserCheck size={11} className="text-[#00705a]" />
                          <span>{stop.supervisor}</span>
                        </div>
                      )}
                    </div>

                    {i < routeStops.length - 1 && (
                      <div className="flex flex-col items-center px-1">
                        <span className={`px-2 py-0.5 rounded text-[8px] font-extrabold flex items-center gap-1 ${
                          (stop.transportModeToNext || 'Road') === 'Rail'
                            ? 'bg-blue-100 text-blue-700'
                            : 'bg-emerald-100 text-[#00705a]'
                        }`}>
                          {(stop.transportModeToNext || 'Road') === 'Rail' ? <Train size={10} /> : <Truck size={10} />}
                          <span>{stop.transportModeToNext || 'Road'}</span>
                        </span>
                        <div className="flex items-center my-0.5">
                          <div className={`h-0.5 w-4 ${
                            (stop.transportModeToNext || 'Road') === 'Rail' ? 'border-t-2 border-dashed border-blue-400' : 'bg-emerald-500'
                          }`} />
                          <ArrowRight size={12} className={
                            (stop.transportModeToNext || 'Road') === 'Rail' ? 'text-blue-600' : 'text-emerald-600'
                          } />
                        </div>
                      </div>
                    )}
                  </React.Fragment>
                ))}
              </div>
            </div>

            {/* Sequence Table */}
            <div className="space-y-2 pt-2">
              <div className="text-xs font-black uppercase tracking-wider text-slate-900">
                Detailed Stop Roster
              </div>
              <div className="space-y-1.5">
                {routeStops.map((stop, i) => (
                  <div key={stop.id} className="p-2 bg-slate-50 rounded-xl border border-slate-200 text-xs flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <span className="w-5 h-5 rounded-full bg-[#00705a] text-white font-black text-xs flex items-center justify-center font-mono shrink-0">
                        {stop.sequenceLetter}
                      </span>
                      <div>
                        <div className="font-bold text-slate-900">{stop.name}</div>
                        <div className="text-[10px] text-slate-500">
                          {stop.locationType.replace('_', ' ')} · {stop.activity === 'LOADING' ? 'Loading Location' : 'Unloading Location'} {stop.supervisor ? `· Supervisor: ${stop.supervisor}` : ''}
                        </div>
                      </div>
                    </div>
                    {i < routeStops.length - 1 && (
                      <div className="text-[10px] font-bold text-slate-700 bg-white px-2 py-1 rounded-lg border border-slate-200 flex items-center gap-1">
                        <span>Mode:</span>
                        <strong className="text-[#00705a]">{stop.transportModeToNext || 'Road'}</strong>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 flex justify-end">
              <button
                type="button"
                onClick={() => setIsPreviewModalOpen(false)}
                className="px-5 py-2 bg-slate-900 text-white rounded-xl text-xs font-bold hover:bg-black cursor-pointer"
              >
                Close Preview
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
