import React, { useState } from "react";
import { 
  Trello, 
  UserCheck, 
  MapPin, 
  Phone, 
  ArrowRightLeft, 
  ChevronRight, 
  Award,
  Coins,
  DollarSign,
  MessageSquare
} from "lucide-react";
import { useCRM } from "../context/CRMContext";
import { Lead, LeadStatus } from "../types";

export const KanbanPipelineView: React.FC = () => {
  const { leads, updateLead, currentFilterProject, teamMembers, addFollowUp, currentUser } = useCRM();

  // Columns specification
  const columns: { status: LeadStatus; label: string; bg: string; text: string; dot: string }[] = [
    { status: "Cold Leads", label: "Cold Leads", bg: "bg-slate-100 dark:bg-slate-900", text: "text-slate-700 dark:text-slate-350", dot: "bg-slate-400" },
    { status: "Warm Leads", label: "Warm Leads", bg: "bg-yellow-50 dark:bg-yellow-950/20", text: "text-yellow-800 dark:text-yellow-400", dot: "bg-yellow-500" },
    { status: "Hot Leads", label: "Hot Leads", bg: "bg-orange-50 dark:bg-orange-950/20", text: "text-orange-800 dark:text-orange-400", dot: "bg-orange-500" },
    { status: "Survey", label: "Survey Show Unit", bg: "bg-blue-50 dark:bg-blue-950/20", text: "text-blue-800 dark:text-blue-400", dot: "bg-blue-600" },
    { status: "Negosiasi", label: "Negosiasi Harga", bg: "bg-pink-50 dark:bg-pink-950/20", text: "text-pink-800 dark:text-pink-400", dot: "bg-pink-500" },
    { status: "Booking", label: "UTJ Booking", bg: "bg-emerald-50 dark:bg-emerald-950/20", text: "text-emerald-800 dark:text-emerald-400", dot: "bg-emerald-500" },
    { status: "Closing", label: "Closing / Akad", bg: "bg-green-100 dark:bg-green-950/30", text: "text-green-800 dark:text-green-400", dot: "bg-green-600" },
  ];

  // Drag and drop state
  const [draggedLeadId, setDraggedLeadId] = useState<string | null>(null);
  const [salesFilter, setSalesFilter] = useState("All");

  // Filter leads by global project filter and sales filter
  const filteredLeads = leads.filter(l => {
    const matchesProj = currentFilterProject === "All" || l.namaProyek === currentFilterProject;
    const matchesSales = currentUser?.role === "Sales"
      ? l.assignedSalesId === currentUser.id
      : (salesFilter === "All" || l.assignedSalesId === salesFilter);
    return matchesProj && matchesSales;
  });

  const handleDragStart = (leadId: string) => {
    setDraggedLeadId(leadId);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault(); // allow drop
  };

  const handleDrop = (e: React.DragEvent, status: LeadStatus) => {
    e.preventDefault();
    if (!draggedLeadId) return;

    const leadToMove = leads.find(l => l.id === draggedLeadId);
    if (leadToMove && leadToMove.status !== status) {
      // Append a timeline log before changing status
      addFollowUp(
        leadToMove.id,
        {
          stage: leadToMove.followUpStage,
          note: `Prospek dipindahkan ke kolom pipeline: '${status}' (Operasi Drag and Drop Kanban).`,
          status: status,
          type: "system"
        },
        status,
        leadToMove.followUpStage
      );
    }
    setDraggedLeadId(null);
  };

  // Quick helper to move lead states via click-based dropdown actions for mobile devices
  const handleDropdownMove = (lead: Lead, targetStatus: LeadStatus) => {
    if (lead.status === targetStatus) return;
    addFollowUp(
      lead.id,
      {
        stage: lead.followUpStage,
        note: `Prospek dipindahkan ke kolom pipeline: '${targetStatus}' (Melalui pilihan menu klik).`,
        status: targetStatus,
        type: "system"
      },
      targetStatus,
      lead.followUpStage
    );
  };

  return (
    <div className="space-y-6">
      
      {/* Title block */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Trello className="w-5 h-5 text-orange-500" />
            <span>Kanban Sales Pipeline</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Tarik dan lepas kartu prospek untuk mengubah status funnel penjualan secara interaktif.
          </p>
        </div>
        
        {/* Helper info badge & sales filter */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Sales Filter dropdown */}
          {currentUser?.role !== "Sales" && (
            <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-950 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 font-medium font-sans">
              <UserCheck className="w-3.5 h-3.5 text-orange-500 shrink-0" />
              <span>Sales:</span>
              <select
                value={salesFilter}
                onChange={(e) => setSalesFilter(e.target.value)}
                className="bg-transparent border-none p-0 focus:outline-none focus:ring-0 text-slate-700 dark:text-slate-300 font-semibold cursor-pointer text-xs"
              >
                <option value="All">Semua Sales</option>
                {teamMembers.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <span className="text-[10px] bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 font-semibold px-2.5 py-1.5 rounded-lg border border-blue-200 dark:border-blue-800">
            Proyek Terfilter: <strong className="text-blue-900 dark:text-blue-100">{currentFilterProject === "All" ? "Semua Proyek" : currentFilterProject}</strong>
          </span>
        </div>
      </div>

      {/* Kanban Board Container scrollable horizontally on smaller screens */}
      <div className="flex items-start gap-4 overflow-x-auto pb-6 outline-none">
        {columns.map((col) => {
          const colLeads = filteredLeads.filter(l => l.status === col.status);
          
          return (
            <div
              key={col.status}
              onDragOver={handleDragOver}
              onDrop={(e) => handleDrop(e, col.status)}
              className={`w-72 shrink-0 ${col.bg} p-3 rounded-2xl border border-slate-250 dark:border-slate-800/80 flex flex-col max-h-[75vh] min-h-[500px]`}
            >
              {/* Column Header */}
              <div className="flex items-center justify-between mb-3.5 pb-2 border-b border-slate-200 dark:border-slate-800 shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <span className={`w-2 h-2 rounded-full ${col.dot} shrink-0`} />
                  <span className={`text-xs font-bold ${col.text} truncate`}>{col.label}</span>
                </div>
                <span className="text-[10px] bg-slate-200/60 dark:bg-slate-850 text-slate-600 dark:text-slate-400 font-bold px-2 py-0.5 rounded-full font-mono">
                  {colLeads.length}
                </span>
              </div>

              {/* Column Cards Sandbox Container */}
              <div className="flex-1 overflow-y-auto space-y-2.5 pr-0.5">
                {colLeads.length === 0 ? (
                  <div className="h-28 border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-xl flex items-center justify-center text-center p-4">
                    <span className="text-[10px] text-slate-400">Tarik kartu ke kolom ini</span>
                  </div>
                ) : (
                  colLeads.map((lead) => {
                    const assignSales = teamMembers.find(t=>t.id === lead.assignedSalesId);
                    const latestFU = lead.followUpHistory && lead.followUpHistory.length > 0
                      ? [...lead.followUpHistory].reverse().find(h => h.type !== "system") || lead.followUpHistory[lead.followUpHistory.length - 1]
                      : null;
                    return (
                      <div
                        key={lead.id}
                        draggable
                        onDragStart={() => handleDragStart(lead.id)}
                        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3.5 rounded-xl text-xs hover:shadow transition-shadow cursor-grab active:cursor-grabbing space-y-2 relative group"
                      >
                        {/* Project details */}
                        <div className="flex items-center justify-between gap-1.5 border-b border-slate-100 dark:border-slate-800/60 pb-1.5 text-[10px] text-slate-400">
                          <span className="truncate font-semibold text-slate-500">{lead.namaProyek}</span>
                          <span className="shrink-0 font-bold text-blue-600">t-{lead.followUpStage}</span>
                        </div>

                        {/* Name and Domisili */}
                        <div>
                          <h4 className="font-bold text-slate-850 dark:text-slate-100 text-xs sm:text-xs tracking-tight line-clamp-1 group-hover:text-orange-500 transition-colors">
                            {lead.nama}
                          </h4>
                          <p className="text-[10px] text-slate-400 mt-0.5 flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-red-400 shrink-0" />
                            <span className="truncate">{lead.domisili || "Yogyakarta"} · {lead.pekerjaan || "Swasta"}</span>
                          </p>
                        </div>

                        {/* Payment indicator badge */}
                        <div className="flex items-center justify-between gap-2.5 pt-1 border-t border-slate-100 dark:border-slate-800/60">
                          <span className="text-[9px] bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 px-1.5 py-0.2 rounded font-medium">
                            {lead.pembayaran}
                          </span>
                          
                          {/* Mini avatar of assigned sales */}
                          <div className="flex items-center gap-1.5">
                            <img 
                              src={assignSales?.avatar} 
                              alt="sales" 
                              className="w-4 h-4 rounded-full object-cover shrink-0" 
                              title={assignSales?.name}
                              referrerPolicy="no-referrer"
                            />
                            {/* Dropdown selector fallback for mobile (since drag & drop is tricky on small touch devices) */}
                            <select
                              value={lead.status}
                              onChange={(e) => handleDropdownMove(lead, e.target.value as LeadStatus)}
                              className="block sm:hidden text-[9px] bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-0 px-1 focus:outline-none"
                            >
                              {columns.map(c => (
                                <option key={c.status} value={c.status}>{c.status}</option>
                              ))}
                            </select>
                          </div>
                        </div>

                        {/* Latest follow-up note (Catatan Interaksi & Hasil Follow Up) */}
                        {latestFU && (
                          <div className="mt-2 pt-2 border-t border-dashed border-slate-100 dark:border-slate-800/60 text-[10px] text-slate-500 dark:text-slate-450">
                            <div className="flex items-center gap-1 text-[9px] font-bold text-slate-450 dark:text-slate-500 mb-0.5">
                              <MessageSquare className="w-3 h-3 text-blue-500 shrink-0" />
                              <span className="uppercase tracking-wider">Hasil Follow Up:</span>
                              {latestFU.type && (
                                <span className="uppercase text-[8px] px-1 bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 rounded font-bold font-mono">
                                  {latestFU.type}
                                </span>
                              )}
                            </div>
                            <p className="line-clamp-2 leading-relaxed text-slate-600 dark:text-slate-350 italic">
                              "{latestFU.note}"
                            </p>
                          </div>
                        )}

                      </div>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
      </div>

    </div>
  );
};
