import React, { useState, useEffect } from "react";
import { 
  Building2, 
  MapPin, 
  FileDown, 
  Layers, 
  TrendingUp, 
  Plus, 
  Edit3, 
  CheckCircle, 
  Smartphone, 
  ExternalLink,
  DollarSign,
  AlertCircle,
  Trash2,
  X,
  Share2,
  Upload,
  Image as ImageIcon,
  Map,
  Copy,
  Check,
  Send,
  FileText,
  Search,
  Eye,
  SlidersHorizontal,
  ChevronDown
} from "lucide-react";
import { useCRM } from "../context/CRMContext";
import { PropertyProject } from "../types";

// Interface definitions for the premium files and kits
interface PriceListFile {
  id: string;
  name: string;
  uploadedAt: string;
  size: string;
  url: string;
}

interface MarketingKitItem {
  id: string;
  title: string;
  category: "Flyer" | "Brosur" | "Foto Unit" | "Copywriting";
  url: string;
  desc?: string;
  textTemplate?: string;
}

export const ProjectManagementView: React.FC = () => {
  const { projects, addProject, deleteProject, updateProject } = useCRM();

  const [managedProjects, setManagedProjects] = useState<PropertyProject[]>(projects);
  const [showAddProjectModal, setShowAddProjectModal] = useState(false);

  // Sync state with local context updates
  useEffect(() => {
    setManagedProjects(projects);
  }, [projects]);

  // Price List state
  const [selectedPriceListProject, setSelectedPriceListProject] = useState<PropertyProject | null>(null);
  const [projectPriceLists, setProjectPriceLists] = useState<Record<string, PriceListFile[]>>({
    "proj-1": [
      { id: "pl-1", name: "PriceList_Arcadia_Amaris-Baron_2026.pdf", uploadedAt: "2026-06-10", size: "1.4 MB", url: "#" },
      { id: "pl-2", name: "PriceList_Arcadia_Deluxe_Hook_Rev.pdf", uploadedAt: "2026-06-12", size: "850 KB", url: "#" },
    ],
    "proj-2": [
      { id: "pl-3", name: "PriceList_Serene_Scandinavian_v2.pdf", uploadedAt: "2026-06-15", size: "1.2 MB", url: "#" },
    ],
    "proj-3": [
      { id: "pl-4", name: "PriceList_Grand_Boulevard_Lotus_Lotus-Premium_Final.pdf", uploadedAt: "2026-06-18", size: "2.1 MB", url: "#" },
    ],
  });

  const [fileToUpload, setFileToUpload] = useState<File | null>(null);
  const [dragOverSim, setDragOverSim] = useState(false);
  const [previewPdfFile, setPreviewPdfFile] = useState<PriceListFile | null>(null);
  const [pdfZoom, setPdfZoom] = useState(100);

  // Marketing Kit state
  const [selectedMarketingKitProject, setSelectedMarketingKitProject] = useState<PropertyProject | null>(null);
  const [activeMarketingKitTab, setActiveMarketingKitTab] = useState<"Flyer" | "Brosur" | "Foto Unit" | "Copywriting">("Flyer");
  const [copiedItemId, setCopiedItemId] = useState<string | null>(null);

  // Siteplan state
  const [selectedSiteplanProject, setSelectedSiteplanProject] = useState<PropertyProject | null>(null);
  const [selectedSiteplanLot, setSelectedSiteplanLot] = useState<string | null>(null);

  // Static marketing kits grouped by project ID
  const projectMarketingKits: Record<string, MarketingKitItem[]> = {
    "proj-1": [
      {
        id: "mk-1-1",
        title: "Flyer Promo Berkah Juni Arcadia",
        category: "Flyer",
        url: "https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?w=600&auto=format&fit=crop&q=80",
        desc: "Flyer promo Juni berkah: DP Ringan 5% & AC gratis tiap kamar",
        textTemplate: "PROMO ISTIMEWA ARCADIA TOWNHOUSE!\nHunian modern tropis di Yogyakarta mulai Rp 650 Juta-an.\n\n⚡ SPECIAL PROMO JUNI:\n- DP Hanya 5% (Bisa dicicil)\n- GRATIS AC untuk setiap kamar\n- Free Biaya Balik Nama & AJB\n\nLokasi premium, selangkah ke akses kampus ternama.\nInfo Brosur detail & pemesanan silakan hubungi kami segera!"
      },
      {
        id: "mk-1-2",
        title: "Brosur Lengkap High-Res Arcadia",
        category: "Brosur",
        url: "https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?w=600&auto=format&fit=crop&q=80",
        desc: "Brosur format cetak komplit peta lokasi, spesifikasi material premium",
        textTemplate: "Brosur Arcadia Townhouse lengkap berisi spesifikasi pondasi batu kali, bata merah press, kusen jati perhutani, lantai granit tile 60x60. Hubungi sales support untuk kunjungan lokasi!"
      },
      {
        id: "mk-1-3",
        title: "Foto Ruang Tamu Show Unit Tipe Baron",
        category: "Foto Unit",
        url: "https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?w=600&auto=format&fit=crop&q=80",
        desc: "Interior living room aesthetic fully-furnished",
        textTemplate: "Yuk intip cantiknya show unit tipe Baron di Arcadia Townhouse! Desain open-space modern sangat lapang dan estetik."
      },
      {
        id: "mk-1-4",
        title: "Foto Kamar Utama Amaris",
        category: "Foto Unit",
        url: "https://images.unsplash.com/photo-1616486338812-3dadae4b4ace?w=600&auto=format&fit=crop&q=80",
        desc: "Kamar utama pencahayaan alami sirkulasi udara baik",
        textTemplate: "Desain kamar utama tipe Amaris yang super tenang dan sejuk. Sangat nyaman untuk rehat maksimal sepulang kerja!"
      },
      {
        id: "mk-1-5",
        title: "Template Blast WhatsApp Hot Buyer",
        category: "Copywriting",
        url: "",
        desc: "Call-to-action follow up prospek berminat",
        textTemplate: "Halo Bapak/Ibu,\n\nSalam hangat dari Arcadia Townhouse Yogyakarta. Apakah ada rencana luang minggu ini untuk agenda survei lokasi melihat show-unit eksklusif kami?\n\nDapatkan souvenir mug keramik cantik eksklusif kami khusus untuk kunjungan survei terjadwalkan minggu ini. Hubungi saya untuk booking waktu ternyaman!"
      }
    ],
    "proj-2": [
      {
        id: "mk-2-1",
        title: "Scandinavian Design Flyer Serene",
        category: "Flyer",
        url: "https://images.unsplash.com/photo-1600566753376-12c8ab7fb75b?w=600&auto=format&fit=crop&q=80",
        desc: "Visual fasad depan modern scandinavian",
        textTemplate: "SERENE RESIDENCE CIBINONG\nHunian Estetik dengan Konsep Scandinavian Tropis!\n\nHarga bersahabat mulai Rp 450 Jutaan.\nHanya 5 menit ke Stasiun KRL, akses commuter super praktis!\n\nBooking sekarang, dapatkan subsidi biaya KPR s.d 20 Juta!"
      },
      {
        id: "mk-2-2",
        title: "Foto Dapur Minimalis Meja Granit",
        category: "Foto Unit",
        url: "https://images.unsplash.com/photo-1556911220-e15b29be8c8f?w=600&auto=format&fit=crop&q=80",
        desc: "Layout dapur fungsional hemat tempat",
        textTemplate: "Dapur impian modern minimalis ala Scandinavian siap pakai di Serene Residence. Sudah include instalasi air bersih jetpump."
      },
      {
        id: "mk-2-3",
        title: "Template Chat Broadcast Gaji 8 Jt",
        category: "Copywriting",
        url: "",
        desc: "Rekomendasi cicilan ideal 3 Juta-an per bulan",
        textTemplate: "Mau punya rumah sendiri dengan cicilan ringan Rp 3 Juta-an/bulan?\n\nHadir di Serene Residence Cibinong, hunian Scandinavian premium bebas banjir. Cocok untuk pasangan muda profesional bergaji 8 Jutaan.\nKlaim bebas biaya KPR sekarang sebelum promo habis!"
      }
    ],
    "proj-3": [
      {
        id: "mk-3-1",
        title: "Grand Boulevard Premium Flyer",
        category: "Flyer",
        url: "https://images.unsplash.com/photo-1512918728675-ed5a9ecdebfd?w=600&auto=format&fit=crop&q=80",
        desc: "Mansion megah 3 lantai ultra modern",
        textTemplate: "KEMEGAHAN GRAND BOULEVARD BSD CITY\nHunian Smart Home Premium Elite mulai Rp 1.85 Milyar!\n\nNikmati fasilitas Private Pool, Solar Panel modern ramah lingkungan, dan Smart Keyless Access.\nInfo VIP private tour hubungi kami."
      },
      {
        id: "mk-3-2",
        title: "Private Pool View Grand Boulevard",
        category: "Foto Unit",
        url: "https://images.unsplash.com/photo-1576013551627-0cc20b96c2a7?w=600&auto=format&fit=crop&q=80",
        desc: "Teras belakang dilengkapi kolam renang privat asri",
        textTemplate: "Nikmati sore santai meredakan penat bersama keluarga di private pool belakang rumah Anda sendiri. Surga kedamaian sejati hanya di Grand Boulevard!"
      }
    ]
  };

  // Simulated Price List PDF Upload handler
  const handlePriceListUploadSubmit = (e: React.FormEvent, projId: string) => {
    e.preventDefault();
    const name = fileToUpload ? fileToUpload.name : `PriceList_Revision_${Date.now().toString().slice(-4)}.pdf`;
    const size = fileToUpload ? `${(fileToUpload.size / (1024 * 1024)).toFixed(1)} MB` : "1.2 MB";
    const uploadedAt = new Date().toISOString().split("T")[0];

    const newDoc: PriceListFile = {
      id: "pl-" + Date.now(),
      name,
      uploadedAt,
      size,
      url: "#"
    };

    setProjectPriceLists(prev => ({
      ...prev,
      [projId]: [newDoc, ...(prev[projId] || [])]
    }));

    setFileToUpload(null);
  };

  // Toggle unit lot status in siteplan map with reactive data back coupling
  const handleToggleLotStatus = (lotId: string, targetStatus: "available" | "booking" | "sold") => {
    if (!selectedSiteplanProject) return;
    
    // Parse lot identification
    const [block, numStr] = lotId.split("-");
    const lotNum = parseInt(numStr);
    const blockOffset = { A: 0, B: 10, C: 20, D: 30 }[block] || 0;
    const lotIndex = blockOffset + (lotNum - 1);
    
    // Evaluate actual lot's present state
    let currentStatus: "available" | "booking" | "sold" = "available";
    if (lotIndex < selectedSiteplanProject.unitSold) {
      currentStatus = "sold";
    } else if (lotIndex < selectedSiteplanProject.unitSold + selectedSiteplanProject.unitBooking) {
      currentStatus = "booking";
    }
    
    if (currentStatus === targetStatus) return; // No transformation necessary
    
    let available = selectedSiteplanProject.unitAvailable;
    let booking = selectedSiteplanProject.unitBooking;
    let sold = selectedSiteplanProject.unitSold;
    
    // Step 1: Revoke existing count values
    if (currentStatus === "sold") {
      sold--;
    } else if (currentStatus === "booking") {
      booking--;
    } else {
      available--;
    }
    
    // Step 2: Inject target status counts
    if (targetStatus === "sold") {
      sold++;
    } else if (targetStatus === "booking") {
      booking++;
    } else {
      available++;
    }
    
    // Clamp constraints
    available = Math.max(0, available);
    booking = Math.max(0, booking);
    sold = Math.max(0, sold);
    
    const updatedProj: PropertyProject = {
      ...selectedSiteplanProject,
      unitAvailable: available,
      unitBooking: booking,
      unitSold: sold,
      totalUnits: available + booking + sold // Sync overall sum accurately
    };
    
    // Dispatch onto global state & immediately adjust modal viewer scope
    updateProject(updatedProj);
    setSelectedSiteplanProject(updatedProj);
  };

  // Delete project confirmation state
  const [deleteConfirmation, setDeleteConfirmation] = useState<{
    isOpen: boolean;
    projectId?: string;
    projectName?: string;
  }>({
    isOpen: false,
  });

  const [newProject, setNewProject] = useState({
    name: "",
    location: "",
    typeUnitsStr: "",
    totalUnits: 50,
    unitAvailable: 50,
    unitBooking: 0,
    unitSold: 0,
    priceStart: 500000000,
    description: "",
  });

  const handleCreateProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProject.name || !newProject.location) return;

    const added: PropertyProject = {
      id: "proj-" + Date.now(),
      name: newProject.name,
      location: newProject.location,
      typeUnits: newProject.typeUnitsStr ? newProject.typeUnitsStr.split(",").map(s => s.trim()) : ["Tipe Standard"],
      totalUnits: Number(newProject.totalUnits) || 50,
      unitAvailable: Number(newProject.unitAvailable) || 50,
      unitBooking: Number(newProject.unitBooking) || 0,
      unitSold: Number(newProject.unitSold) || 0,
      priceStart: Number(newProject.priceStart) || 500000000,
      priceListUrl: "#",
      marketingKitUrl: "#",
      description: newProject.description || "Residensial eksklusif modern.",
    };

    addProject(added);
    setShowAddProjectModal(false);
    // Reset State
    setNewProject({
      name: "",
      location: "",
      typeUnitsStr: "",
      totalUnits: 50,
      unitAvailable: 50,
      unitBooking: 0,
      unitSold: 0,
      priceStart: 500000000,
      description: "",
    });
  };

  // Quick interactive Stock Counters
  const adjustStock = (projId: string, type: 'available' | 'booking' | 'sold', dir: 'up' | 'down') => {
    const updatedProj = managedProjects.find(p => p.id === projId);
    if (!updatedProj) return;

    let available = updatedProj.unitAvailable;
    let booking = updatedProj.unitBooking;
    let sold = updatedProj.unitSold;

    if (type === 'available') {
      available = dir === 'up' ? available + 1 : Math.max(0, available - 1);
    } else if (type === 'booking') {
      booking = dir === 'up' ? booking + 1 : Math.max(0, booking - 1);
    } else if (type === 'sold') {
      sold = dir === 'up' ? sold + 1 : Math.max(0, sold - 1);
    }

    // Keep total units consistent
    const totalUnits = available + booking + sold;

    const finalProj: PropertyProject = {
      ...updatedProj,
      unitAvailable: available,
      unitBooking: booking,
      unitSold: sold,
      totalUnits // auto recalculate
    };

    updateProject(finalProj);
  };

  // Calculated overall stocks stats
  const aggregateTotalUnits = managedProjects.reduce((sum, p) => sum + p.totalUnits, 0);
  const aggregateAvailable = managedProjects.reduce((sum, p) => sum + p.unitAvailable, 0);
  const aggregateBooking = managedProjects.reduce((sum, p) => sum + p.unitBooking, 0);
  const aggregateSold = managedProjects.reduce((sum, p) => sum + p.unitSold, 0);

  // Property premium images list corresponding to IDs
  const projectPhotos = [
    "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=600&auto=format&fit=crop&q=80", // proj-1
    "https://images.unsplash.com/photo-1605276374104-dee2a0ed3cd6?w=600&auto=format&fit=crop&q=80", // proj-2
    "https://images.unsplash.com/photo-1512917774080-9991f1c4c750?w=600&auto=format&fit=crop&q=80"  // proj-3
  ];

  return (
    <div className="space-y-6">
      
      {/* Title block */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100 font-sans tracking-tight">Project Property & Stocks</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Pantau peta persediaan unit kaveling yang siap dipasarkan di lapangan.</p>
        </div>
        
        <button
          onClick={() => setShowAddProjectModal(true)}
          className="bg-blue-800 hover:bg-blue-900 text-white font-bold text-xs p-2 px-5 py-2.5 rounded-lg flex items-center gap-2 transition-transform hover:-translate-y-0.5 shadow-md shadow-blue-900/10"
        >
          <Plus className="w-4 h-4 text-orange-400" />
          <span>Tambah Project Baru</span>
        </button>
      </div>

      {/* Aggregate Stocks Metrics row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-slate-900 text-white p-4 rounded-xl border border-slate-800 shadow-sm">
          <span className="text-[10px] text-slate-400 block font-bold uppercase tracking-wider">Total Kaveling Unit</span>
          <h3 className="text-2xl font-bold font-mono mt-0.5 text-slate-100">{aggregateTotalUnits}</h3>
          <p className="text-[9px] text-slate-400 mt-1">Gabungan seluruh master project</p>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <span className="text-[10px] text-slate-400 block font-bold uppercase tracking-wider">Unit Available</span>
          <h3 className="text-2xl font-bold font-mono mt-0.5 text-blue-600 dark:text-blue-400">{aggregateAvailable}</h3>
          <p className="text-[9px] text-slate-400 mt-1">Ready stock siap dipasarkan</p>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <span className="text-[10px] text-slate-400 block font-bold uppercase tracking-wider">Unit Booking (Hold)</span>
          <h3 className="text-2xl font-bold font-mono mt-0.5 text-orange-500">{aggregateBooking}</h3>
          <p className="text-[9px] text-slate-400 mt-1">Uang Tanda Jadi telah disetorkan</p>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <span className="text-[10px] text-slate-400 block font-bold uppercase tracking-wider">Unit Sold Out</span>
          <h3 className="text-2xl font-bold font-mono mt-0.5 text-green-500">{aggregateSold}</h3>
          <p className="text-[9px] text-slate-400 mt-1">Akad kredit & lunas cash keras</p>
        </div>
      </div>

      {/* Bento Project Listing cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {managedProjects.map((proj, idx) => {
          const pic = projectPhotos[idx % projectPhotos.length];
          const percentSold = Math.round((proj.unitSold / proj.totalUnits) * 100);

          return (
            <div 
              key={proj.id} 
              className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden flex flex-col justify-between"
            >
              {/* Image Frame background */}
              <div className="h-44 relative overflow-hidden bg-slate-900">
                <img 
                  src={pic} 
                  alt={proj.name} 
                  className="w-full h-full object-cover opacity-90 transition-transform duration-500 hover:scale-105"
                  referrerPolicy="no-referrer"
                />
                
                {/* Float Starting Price */}
                <span className="absolute bottom-3 left-3 px-3 py-1 bg-slate-950/80 backdrop-blur-md rounded-lg text-emerald-400 font-mono text-xs font-bold border border-emerald-500/20 shadow-lg">
                  Mulai Rp {(proj.priceStart / 1000000).toFixed(0)} Jt
                </span>

                {/* Status percentage */}
                <span className="absolute top-3 right-3 px-2 py-0.5 bg-blue-800 text-white font-mono text-[9px] font-bold rounded">
                  {percentSold}% Terjual
                </span>
              </div>

              {/* Info Detail block */}
              <div className="p-4 flex-1 flex flex-col justify-between space-y-4">
                
                {/* Title and descriptions */}
                <div className="space-y-1">
                  <div className="flex items-start justify-between">
                    <h4 className="font-bold text-slate-900 dark:text-slate-100 text-sm tracking-tight">{proj.name}</h4>
                    <button
                      type="button"
                      onClick={() => setDeleteConfirmation({
                        isOpen: true,
                        projectId: proj.id,
                        projectName: proj.name
                      })}
                      className="p-1 text-slate-400 hover:text-red-500 hover:bg-slate-150 dark:hover:bg-slate-800 rounded transition-colors shrink-0"
                      title="Hapus Project"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p className="text-[10px] text-slate-400 flex items-center gap-1 font-semibold">
                    <MapPin className="w-3 h-3 text-red-500 shrink-0" />
                    {proj.location}
                  </p>
                  <p className="text-[10.5px] text-slate-500 dark:text-slate-405 leading-relaxed italic line-clamp-2 pt-1">
                    "{proj.description}"
                  </p>
                </div>

                {/* Micro Stock Progress meters with Clickable Triggers */}
                <div className="space-y-2.5 pt-3.5 border-t border-slate-100 dark:border-slate-800">
                  <h5 className="text-[10px] text-slate-400 uppercase font-extrabold tracking-wider mb-2.5 block">Manajemen Stock Kaveling</h5>
                  
                  {/* Stock counter 1: Available */}
                  <div className="flex items-center justify-between text-xs font-medium">
                    <span className="text-slate-600 dark:text-slate-400">Available Stock</span>
                    <div className="flex items-center gap-2 font-bold font-mono text-slate-850 dark:text-slate-200">
                      <button 
                        onClick={() => adjustStock(proj.id, 'available', 'down')}
                        className="w-8 h-8 text-sm bg-slate-100 dark:bg-slate-800 hover:bg-blue-100 hover:text-blue-600 rounded-lg flex items-center justify-center font-bold active:scale-90 transition-transform cursor-pointer"
                        title="Kurangi Stock"
                      >-</button>
                      <span className="w-7 text-center">{proj.unitAvailable}</span>
                      <button 
                        onClick={() => adjustStock(proj.id, 'available', 'up')}
                        className="w-8 h-8 text-sm bg-slate-100 dark:bg-slate-800 hover:bg-blue-100 hover:text-blue-600 rounded-lg flex items-center justify-center font-bold active:scale-90 transition-transform cursor-pointer"
                        title="Tambah Stock"
                      >+</button>
                    </div>
                  </div>

                  {/* Stock counter 2: Booking */}
                  <div className="flex items-center justify-between text-xs font-medium">
                    <span className="text-slate-600 dark:text-slate-400">Booking Hold (UTJ)</span>
                    <div className="flex items-center gap-2 font-bold font-mono text-slate-850 dark:text-slate-200">
                      <button 
                        onClick={() => adjustStock(proj.id, 'booking', 'down')}
                        className="w-8 h-8 text-sm bg-slate-100 dark:bg-slate-800 hover:bg-orange-100 hover:text-orange-600 rounded-lg flex items-center justify-center font-bold active:scale-90 transition-transform cursor-pointer"
                        title="Kurangi Booking"
                      >-</button>
                      <span className="w-7 text-center">{proj.unitBooking}</span>
                      <button 
                        onClick={() => adjustStock(proj.id, 'booking', 'up')}
                        className="w-8 h-8 text-sm bg-slate-100 dark:bg-slate-800 hover:bg-orange-100 hover:text-orange-600 rounded-lg flex items-center justify-center font-bold active:scale-90 transition-transform cursor-pointer"
                        title="Tambah Booking"
                      >+</button>
                    </div>
                  </div>

                  {/* Stock counter 3: Sold */}
                  <div className="flex items-center justify-between text-xs font-medium">
                    <span className="text-slate-600 dark:text-slate-400">Sold Out (Akad/Lunas)</span>
                    <div className="flex items-center gap-2 font-bold font-mono text-slate-850 dark:text-slate-200">
                      <button 
                        onClick={() => adjustStock(proj.id, 'sold', 'down')}
                        className="w-8 h-8 text-sm bg-slate-100 dark:bg-slate-800 hover:bg-green-150 hover:text-green-650 rounded-lg flex items-center justify-center font-bold active:scale-90 transition-transform cursor-pointer"
                        title="Kurangi Terjual"
                      >-</button>
                      <span className="w-7 text-center">{proj.unitSold}</span>
                      <button 
                        onClick={() => adjustStock(proj.id, 'sold', 'up')}
                        className="w-8 h-8 text-sm bg-slate-100 dark:bg-slate-800 hover:bg-green-150 hover:text-green-650 rounded-lg flex items-center justify-center font-bold active:scale-90 transition-transform cursor-pointer"
                        title="Tambah Terjual"
                      >+</button>
                    </div>
                  </div>

                </div>

                {/* Sub-units types list details */}
                <div className="p-2.5 bg-slate-50 dark:bg-slate-950/40 rounded-xl border border-slate-150 dark:border-slate-800 text-[10.5px]">
                  <span className="block font-bold text-slate-400 uppercase tracking-widest text-[9px] mb-1">Pilihan Tipe Unit:</span>
                  <div className="flex flex-wrap gap-1">
                    {proj.typeUnits.map((type, i) => (
                      <span key={i} className="px-2 py-0.5 bg-white dark:bg-slate-900 rounded font-semibold text-slate-600 dark:text-slate-350 shadow-[0_1px_2px_rgba(0,0,0,0.05)] border border-slate-200/40 dark:border-slate-800/40">{type}</span>
                    ))}
                  </div>

                  {/* Dynamic interactive Siteplan trigger */}
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedSiteplanProject(proj);
                      setSelectedSiteplanLot(null);
                    }}
                    className="w-full mt-2.5 py-2 px-3 bg-red-500/10 hover:bg-red-550/20 border border-red-500/25 text-rose-600 dark:text-rose-400 text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all cursor-pointer shadow-xs"
                  >
                    <Map className="w-3.5 h-3.5 text-rose-500 animate-pulse shrink-0" />
                    <span>🗺️ Lihat Siteplan & Peta Kaveling</span>
                  </button>
                </div>

              </div>

              {/* Marketing Kit File Downloads panel */}
              <div className="p-3 bg-slate-50 dark:bg-slate-950/40 border-t border-slate-100 dark:border-slate-800 flex gap-2 shrink-0">
                <button
                  onClick={() => setSelectedPriceListProject(proj)}
                  className="flex-1 py-2 px-2.5 bg-white dark:bg-slate-900 border border-slate-250 dark:border-slate-800 text-[10px] font-bold rounded-lg hover:bg-slate-100 dark:hover:bg-slate-850 text-slate-700 dark:text-slate-300 flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                  <span>Price List PDF</span>
                </button>
                <button
                  onClick={() => {
                    setSelectedMarketingKitProject(proj);
                    setActiveMarketingKitTab("Flyer");
                  }}
                  className="flex-1 py-2 px-2.5 bg-white dark:bg-slate-900 border border-slate-250 dark:border-slate-800 text-[10px] font-bold rounded-lg hover:bg-slate-100 dark:hover:bg-slate-850 text-slate-700 dark:text-slate-300 flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
                >
                  <ImageIcon className="w-3.5 h-3.5 text-orange-500 shrink-0" />
                  <span>Marketing Kit</span>
                </button>
              </div>

            </div>
          );
        })}
      </div>

      {/* MODAL: DAFTAR PROYEK BARU */}
      {showAddProjectModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-xl w-full max-w-md border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between border-b border-slate-800">
              <h3 className="text-sm font-bold flex items-center gap-1.5"><Building2 className="w-5 h-5 text-orange-500" /> Daftarkan Project Properti Baru</h3>
              <button onClick={() => setShowAddProjectModal(false)} className="hover:bg-slate-850 p-1 rounded">✕</button>
            </div>
            
            <form onSubmit={handleCreateProject} className="p-5 space-y-4">
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-550 block mb-1">Nama Project Properti</label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Arcadia Mansion"
                  value={newProject.name}
                  onChange={(e) => setNewProject(prev => ({ ...prev, name: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="text-[10px] font-bold uppercase text-slate-550 block mb-1">Lokasi Proyek</label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Sleman, Yogyakarta"
                  value={newProject.location}
                  onChange={(e) => setNewProject(prev => ({ ...prev, location: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="text-[10px] font-bold uppercase text-slate-550 block mb-1">Tipe Unit (Pisahkan dengan koma)</label>
                <input
                  type="text"
                  placeholder="Contoh: Tipe 45, Tipe 60, Tipe 80 Hook"
                  value={newProject.typeUnitsStr}
                  onChange={(e) => setNewProject(prev => ({ ...prev, typeUnitsStr: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-[10px] font-bold uppercase text-slate-550 block mb-1">Total Unit</label>
                  <input
                    type="number"
                    value={newProject.totalUnits}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setNewProject(prev => ({ ...prev, totalUnits: val, unitAvailable: val }));
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase text-slate-550 block mb-1">Mulai Harga (IDR)</label>
                  <input
                    type="number"
                    value={newProject.priceStart}
                    onChange={(e) => setNewProject(prev => ({ ...prev, priceStart: Number(e.target.value) }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="text-[10px] font-bold uppercase text-slate-550 block mb-1">Deskripsi Singkat Proyek</label>
                <textarea
                  rows={2}
                  placeholder="Tuliskan keunggulan utama residensial..."
                  value={newProject.description}
                  onChange={(e) => setNewProject(prev => ({ ...prev, description: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
                ></textarea>
              </div>

              <div className="pt-3 border-t border-slate-100 flex justify-end gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setShowAddProjectModal(false)}
                  className="px-4 py-2 hover:bg-slate-100 text-slate-500 font-bold rounded-lg"
                >
                  Batalkan
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-blue-800 hover:bg-blue-900 text-white font-bold rounded-lg"
                >
                  Simpan Project
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CUSTOM DELETE CONFIRMATION MODAL */}
      {deleteConfirmation.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fade-in">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-2xl relative animate-in zoom-in-95 duration-200">
            <button
              onClick={() => setDeleteConfirmation({ isOpen: false })}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 text-red-600 dark:text-red-400 mb-4">
              <div className="p-3 bg-red-100 dark:bg-red-950/40 rounded-full">
                <Trash2 className="w-6 h-6 text-red-600 dark:text-red-400" />
              </div>
              <h3 className="text-sm font-bold text-slate-950 dark:text-slate-100 uppercase tracking-wide">
                Konfirmasi Hapus Project
              </h3>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-400 mb-6 leading-relaxed">
              Apakah Anda yakin ingin menghapus project <strong className="text-slate-900 dark:text-slate-100">"{deleteConfirmation.projectName}"</strong> dari database sistem BEST CRM? Tindakan ini bersifat permanen dan seluruh data persediaan kaveling untuk project ini tidak dapat dipulihkan kembali.
            </p>

            <div className="flex items-center justify-end gap-3 font-sans">
              <button
                type="button"
                onClick={() => setDeleteConfirmation({ isOpen: false })}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-205 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-lg text-xs font-semibold transition-colors"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  if (deleteConfirmation.projectId) {
                    deleteProject(deleteConfirmation.projectId);
                  }
                  setDeleteConfirmation({ isOpen: false });
                }}
                className="px-4 py-2 bg-red-650 hover:bg-red-750 text-white rounded-lg text-xs font-bold transition-transform active:scale-[0.98] shadow-md shadow-red-900/10"
              >
                Ya, Hapus Permanen
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 1: PRICE LIST PDF MANAGER & UPLOADER */}
      {selectedPriceListProject && (
        <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs overflow-y-auto animate-fade-in font-sans">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-2xl w-full p-6 shadow-2xl relative animate-in zoom-in-95 duration-200">
            <button
              onClick={() => setSelectedPriceListProject(null)}
              className="absolute top-4 right-4 p-1 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-500 hover:text-slate-850 dark:hover:text-slate-205 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 mb-5">
              <div className="p-2.5 bg-blue-100 dark:bg-blue-950/40 rounded-xl">
                <FileText className="w-6 h-6 text-blue-600 dark:text-blue-400" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 uppercase tracking-wider">
                  Price List PDF Manager
                </h3>
                <p className="text-[10px] text-slate-450 font-semibold">{selectedPriceListProject.name}</p>
              </div>
            </div>

            {/* Simulated Drag & Drop Uploader */}
            <form 
              onSubmit={(e) => handlePriceListUploadSubmit(e, selectedPriceListProject.id)}
              className="mb-6"
            >
              <div 
                className={`border-2 border-dashed rounded-xl p-5 text-center transition-all ${
                  dragOverSim ? "border-blue-500 bg-blue-500/5" : "border-slate-300 dark:border-slate-750 bg-slate-50/50 dark:bg-slate-850/20"
                }`}
                onDragOver={(e) => { e.preventDefault(); setDragOverSim(true); }}
                onDragLeave={() => setDragOverSim(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOverSim(false);
                  if (e.dataTransfer.files && e.dataTransfer.files[0]) {
                    setFileToUpload(e.dataTransfer.files[0]);
                  }
                }}
              >
                <div className="flex flex-col items-center justify-center space-y-2">
                  <Upload className="w-8 h-8 text-slate-400 animate-bounce" />
                  <div className="text-xs text-slate-600 dark:text-slate-300">
                    <span className="font-bold text-blue-600 dark:text-blue-400 cursor-pointer">Pilih File PDF</span> atau seret dokumen ke sini
                  </div>
                  <p className="text-[9px] text-slate-400 font-semibold uppercase">PDF maksimal ukuran 15 MB (Data Terupdate Otomatis)</p>
                  
                  {/* Real input selection */}
                  <input 
                    type="file" 
                    accept=".pdf"
                    className="hidden" 
                    id="pdf-file-selector"
                    onChange={(e) => {
                      if (e.target.files && e.target.files[0]) {
                        setFileToUpload(e.target.files[0]);
                      }
                    }}
                  />
                  <label 
                    htmlFor="pdf-file-selector"
                    className="mt-1 px-3 py-1 bg-white hover:bg-slate-100 dark:bg-slate-850 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-[10px] font-extrabold rounded-lg shadow-xs cursor-pointer text-slate-750"
                  >
                    Cari File
                  </label>
                </div>

                {fileToUpload && (
                  <div className="mt-3 p-2 bg-blue-50 dark:bg-blue-950/20 rounded-lg text-xs text-blue-700 dark:text-blue-300 flex items-center justify-between font-mono">
                    <span className="truncate max-w-[350px] font-semibold">{fileToUpload.name} ({(fileToUpload.size / (1024 * 1024)).toFixed(2)} MB)</span>
                    <button 
                      type="submit"
                      className="px-2.5 py-1 bg-blue-700 hover:bg-blue-850 text-white rounded font-sans text-[10px] font-bold"
                    >
                      Unggah Sekarang
                    </button>
                  </div>
                )}
              </div>
            </form>

            {/* List of Files */}
            <div className="space-y-2.5">
              <h4 className="text-[10px] font-extrabold uppercase text-slate-400 tracking-wider">Arsip Daftar Harga Aktif</h4>
              <div className="max-h-[220px] overflow-y-auto pr-1 space-y-2">
                {(projectPriceLists[selectedPriceListProject.id] || []).map((file) => (
                  <div 
                    key={file.id} 
                    className="p-3 bg-white dark:bg-slate-950/40 border border-slate-150 dark:border-slate-800 rounded-xl flex items-center justify-between hover:border-blue-400/50"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <FileText className="w-5 h-5 text-red-500 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">{file.name}</p>
                        <p className="text-[9px] text-slate-400 font-medium">Uploaded: {file.uploadedAt} • Size: {file.size}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => setPreviewPdfFile(file)}
                        className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-850 text-slate-500 dark:text-slate-400 hover:text-blue-600 rounded-lg transition-colors cursor-pointer"
                        title="Lihat PDF"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => alert(`Mengunduh berkas '${file.name}' resmi (${file.size})...`)}
                        className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-850 text-slate-500 dark:text-slate-400 hover:text-green-600 rounded-lg transition-colors cursor-pointer"
                        title="Unduh Berkas"
                      >
                        <FileDown className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PDF VIEWER SUB-MODAL */}
      {previewPdfFile && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in font-sans">
          <div className="bg-slate-900 border border-slate-850 rounded-2xl w-full max-w-4xl h-[90vh] flex flex-col justify-between overflow-hidden shadow-2xl relative">
            <button
              onClick={() => { setPreviewPdfFile(null); setPdfZoom(100); }}
              className="absolute top-4 right-4 p-1 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            {/* Toolbar PDF viewer */}
            <div className="px-5 py-3.5 bg-slate-950/80 border-b border-slate-850 flex items-center justify-between flex-wrap gap-2 text-white">
              <div className="flex items-center gap-2 min-w-0">
                <FileText className="w-5 h-5 text-red-500 shrink-0 animate-pulse" />
                <span className="text-xs font-bold truncate max-w-[250px]">{previewPdfFile.name}</span>
              </div>
              <div className="flex items-center gap-2">
                <button 
                  onClick={() => setPdfZoom(z => Math.max(50, z - 25))}
                  className="px-2 py-1 bg-slate-800 hover:bg-slate-700 rounded text-[10px] font-bold"
                >
                  Zoom -
                </button>
                <span className="text-xs font-mono font-semibold">{pdfZoom}%</span>
                <button 
                  onClick={() => setPdfZoom(z => Math.min(200, z + 25))}
                  className="px-2 py-1 bg-slate-800 hover:bg-slate-700 rounded text-[10px] font-bold"
                >
                  Zoom +
                </button>
              </div>
              <div className="flex items-center gap-2">
                <button 
                  onClick={() => {
                    navigator.clipboard.writeText(`https://bestcrm.cloud/share/pricelist/${previewPdfFile.id}`);
                    alert("Tautan harga berhasil disalin ke clipboard!");
                  }}
                  className="px-3 py-1 bg-blue-600 hover:bg-blue-700 rounded-lg text-[10px] font-bold flex items-center gap-1 shrink-0"
                >
                  <Copy className="w-3 h-3" />
                  <span>Salin Link Harga</span>
                </button>
              </div>
            </div>

            {/* Document body viewport view */}
            <div className="flex-1 overflow-auto bg-slate-800/40 p-6 flex justify-center items-start">
              <div 
                className="bg-white text-slate-900 p-8 md:p-12 shadow-xl border border-slate-200 transition-all origin-top flex flex-col space-y-6"
                style={{ transform: `scale(${pdfZoom / 100})`, width: "100%", maxWidth: "700px" }}
              >
                {/* Simulated Pricing Sheet header */}
                <div className="border-b-2 border-orange-500 pb-4 text-center">
                  <h2 className="text-xl font-extrabold uppercase tracking-wide text-slate-900">BEST CRM REALTY PRICE LIST RESIDENCE</h2>
                  <p className="text-[9px] text-slate-400 tracking-widest uppercase font-mono mt-0.5">Diterbitkan Resmi: {previewPdfFile.uploadedAt} • Status: AKTIF</p>
                </div>

                <div className="space-y-4 text-xs font-sans">
                  {/* Simulated table of prices and specs */}
                  <div className="grid grid-cols-4 bg-slate-100 p-2 font-bold text-[10px] uppercase border-b border-slate-350">
                    <span>Tipe Unit</span>
                    <span>Kamar Mandi / Tidur</span>
                    <span>Luas Tnh & Bgn</span>
                    <span className="text-right">Estimasi Harga (IDR)</span>
                  </div>
                  
                  <div className="grid grid-cols-4 p-2 border-b border-slate-200 font-semibold">
                    <span>Amaris Premium</span>
                    <span>2 KT / 1 KM</span>
                    <span>T-72 / B-45</span>
                    <span className="text-right text-emerald-600">Rp 650.000.000</span>
                  </div>

                  <div className="grid grid-cols-4 p-2 border-b border-slate-200 font-semibold">
                    <span>Baron Deluxe</span>
                    <span>3 KT / 2 KM</span>
                    <span>T-90 / B-60</span>
                    <span className="text-right text-emerald-600">Rp 825.000.000</span>
                  </div>

                  <div className="grid grid-cols-4 p-2 border-b border-slate-200 font-semibold font-mono text-[11px] bg-amber-50/50">
                    <span className="font-sans font-bold">Candi - Hook</span>
                    <span>4 KT / 3 KM</span>
                    <span>T-120 / B-85</span>
                    <span className="text-right text-emerald-600">Rp 1.150.000.000</span>
                  </div>

                  <div className="grid grid-cols-4 p-2 border-b border-slate-200 font-semibold">
                    <span>Lotus Mansion</span>
                    <span>5 KT / 4 KM</span>
                    <span>T-150 / B-120</span>
                    <span className="text-right text-emerald-600 font-mono text-[11px]">Rp 1.850.000.000</span>
                  </div>
                </div>

                {/* Simulated terms of contract conditions */}
                <div className="p-4 bg-slate-50 border border-slate-250 rounded-lg text-[10px] text-slate-600 leading-relaxed text-justify space-y-1">
                  <p className="font-bold uppercase text-slate-900 border-b border-slate-200 pb-0.5">Ketentuan Pembayaran & Order Kaveling:</p>
                  <p>1. Uang Tanda Jadi (UTJ) Booking senilai Rp 10.000.000 bersifat hangus apabila dibatalkan sepihak.</p>
                  <p>2. Down Payment (DP) 5% harus dibayarkan maksimal 14 hari kerja setelah penyerahan UTJ.</p>
                  <p>3. Harga jual sudah termasuk PPN, instalasi utilitas PDAM/PLN, IMB, dan sertifikat SHM pecah kaveling.</p>
                  <p>4. Suku bunga KPR bersifat fluktuatif mengikuti kebijakan bank penyedia pembiayaan.</p>
                </div>
              </div>
            </div>

            {/* Close footer area */}
            <div className="px-5 py-3.5 bg-slate-950 border-t border-slate-850 flex justify-end gap-2 text-white">
              <button
                onClick={() => { setPreviewPdfFile(null); setPdfZoom(100); }}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 font-bold rounded-lg text-xs"
              >
                Tutup Dokumen
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: MARKETING KIT GALLERY */}
      {selectedMarketingKitProject && (
        <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs overflow-y-auto animate-fade-in font-sans">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-3xl w-full p-6 shadow-2xl relative animate-in zoom-in-95 duration-200">
            <button
              onClick={() => setSelectedMarketingKitProject(null)}
              className="absolute top-4 right-4 p-1 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-500 hover:text-slate-850 dark:hover:text-slate-255 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 mb-5">
              <div className="p-2.5 bg-orange-100 dark:bg-orange-950/40 rounded-xl">
                <ImageIcon className="w-6 h-6 text-orange-600 dark:text-orange-400" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 uppercase tracking-wider">
                  Galeri Marketing Kit
                </h3>
                <p className="text-[10px] text-slate-450 font-semibold">{selectedMarketingKitProject.name} (Siap Share via WhatsApp)</p>
              </div>
            </div>

            {/* Kit Category Filter tabs */}
            <div className="flex border-b border-slate-200 dark:border-slate-800 mb-5 text-xs font-semibold gap-1.5 overflow-x-auto pb-1">
              {(["Flyer", "Brosur", "Foto Unit", "Copywriting"] as const).map((tab) => (
                <button
                  key={tab}
                  onClick={() => setActiveMarketingKitTab(tab)}
                  className={`px-3 py-2 border-b-2 transition-all cursor-pointer whitespace-nowrap ${
                    activeMarketingKitTab === tab 
                      ? "border-orange-500 text-orange-600 dark:text-orange-450 font-bold" 
                      : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400"
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>

            {/* Assets list of marketing items */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-h-[350px] overflow-y-auto pr-1">
              {(projectMarketingKits[selectedMarketingKitProject.id] || [])
                .filter(item => item.category === activeMarketingKitTab)
                .map((item) => {
                  const isCopied = copiedItemId === item.id;
                  
                  return (
                    <div 
                      key={item.id} 
                      className="bg-slate-50 dark:bg-slate-950/40 border border-slate-150 dark:border-slate-850 rounded-xl overflow-hidden flex flex-col justify-between"
                    >
                      {item.url ? (
                        <div className="h-32 bg-slate-900 relative">
                          <img 
                            src={item.url} 
                            alt={item.title} 
                            className="w-full h-full object-cover opacity-90"
                            referrerPolicy="no-referrer"
                          />
                          <span className="absolute top-2 left-2 px-1.5 py-0.5 bg-slate-950/80 rounded font-bold font-mono text-[8px] text-white uppercase tracking-wider">
                            {item.category}
                          </span>
                        </div>
                      ) : (
                        <div className="h-10 bg-slate-100 dark:bg-slate-900 flex items-center justify-center border-b border-slate-200 dark:border-slate-800">
                          <span className="text-[9px] text-slate-400 font-bold uppercase tracking-widest">📝 Salinan Chat Copywriting</span>
                        </div>
                      )}

                      <div className="p-3.5 space-y-2">
                        <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">{item.title}</h4>
                        <p className="text-[10px] text-slate-500 leading-normal line-clamp-2">{item.desc || "Template deskripsi promo unit."}</p>
                        
                        {item.textTemplate && (
                          <div className="p-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[9px] text-slate-600 dark:text-slate-350 font-mono rounded max-h-20 overflow-y-auto whitespace-pre-wrap leading-relaxed select-all">
                            {item.textTemplate}
                          </div>
                        )}
                      </div>

                      {/* Action trigger buttons */}
                      <div className="p-2 border-t border-slate-150 dark:border-slate-800/40 bg-slate-100/40 dark:bg-slate-900/10 flex gap-1 bg-slate-50">
                        {item.textTemplate && (
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(item.textTemplate || "");
                              setCopiedItemId(item.id);
                              setTimeout(() => setCopiedItemId(null), 2500);
                            }}
                            className="flex-1 py-1 px-2 text-xs bg-white hover:bg-slate-105 border border-slate-250 text-slate-700 dark:bg-slate-900 dark:hover:bg-slate-850 dark:border-slate-800 text-slate-300 dark:text-slate-300 rounded-lg flex items-center justify-center gap-1 font-bold shadow-xs transition-colors cursor-pointer"
                          >
                            {isCopied ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3 text-slate-400" />}
                            <span>{isCopied ? "Teks Disalin!" : "Salin Teks"}</span>
                          </button>
                        )}
                        
                        <button
                          type="button"
                          onClick={() => {
                            const template = item.textTemplate || "Brosur resmi property";
                            const waUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(template)}`;
                            window.open(waUrl, "_blank");
                          }}
                          className="flex-1 py-1 px-2 text-xs bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg flex items-center justify-center gap-1 font-bold shadow-xs active:scale-95 transition-transform cursor-pointer"
                        >
                          <Send className="w-3 h-3 text-white" />
                          <span>Share WA</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: INTERACTIVE SITEPLAN MAP MAPPER */}
      {selectedSiteplanProject && (
        <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs overflow-y-auto animate-fade-in font-sans">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-4xl w-full p-6 shadow-2xl relative animate-in zoom-in-95 duration-200">
            <button
              onClick={() => { setSelectedSiteplanProject(null); setSelectedSiteplanLot(null); }}
              className="absolute top-4 right-4 p-1 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-500 hover:text-slate-850 dark:hover:text-slate-225 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 mb-5">
              <div className="p-2.5 bg-rose-100 dark:bg-rose-950/40 rounded-xl">
                <Map className="w-6 h-6 text-rose-600 dark:text-rose-450" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 uppercase tracking-wider">
                  Interactive Siteplan & Peta Kaveling
                </h3>
                <p className="text-[10px] text-slate-450 font-semibold">{selectedSiteplanProject.name} (Sinkronisasi Otomatis Terjual)</p>
              </div>
            </div>

            {/* Micro Live Stock Stats on Top of Siteplan */}
            <div className="grid grid-cols-3 gap-3 mb-6">
              <div className="p-3 bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-150 dark:border-emerald-900 rounded-xl text-center">
                <span className="text-[9px] text-slate-450 uppercase font-black block tracking-wider mb-0.5">Available Stock</span>
                <span className="text-sm font-extrabold text-emerald-600 dark:text-emerald-450 font-mono">{selectedSiteplanProject.unitAvailable} Unit</span>
              </div>
              <div className="p-3 bg-amber-50 dark:bg-amber-950/20 border border-amber-150 dark:border-amber-900 rounded-xl text-center">
                <span className="text-[9px] text-slate-450 uppercase font-black block tracking-wider mb-0.5">Booking / UTJ Hold</span>
                <span className="text-sm font-extrabold text-amber-600 dark:text-amber-450 font-mono">{selectedSiteplanProject.unitBooking} Unit</span>
              </div>
              <div className="p-3 bg-rose-50 dark:bg-rose-950/20 border border-rose-150 dark:border-rose-900 rounded-xl text-center">
                <span className="text-[9px] text-slate-450 uppercase font-black block tracking-wider mb-0.5">Sold (Warna Merah)</span>
                <span className="text-sm font-extrabold text-rose-600 dark:text-rose-450 font-mono">{selectedSiteplanProject.unitSold} Unit</span>
              </div>
            </div>

            {/* Color status explanation legend */}
            <div className="flex flex-wrap items-center justify-center gap-4 text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-6">
              <div className="flex items-center gap-1.5">
                <span className="w-3.5 h-3.5 rounded bg-emerald-500 shadow-xs"></span>
                <span>Available</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-3.5 h-3.5 rounded bg-amber-500 shadow-xs"></span>
                <span>Booking/Hold (UTJ)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-3.5 h-3.5 rounded bg-rose-500 shadow-xs"></span>
                <span className="text-rose-600 dark:text-rose-400">Sold Out (Merah Otomatis)</span>
              </div>
            </div>

            {/* Interactive Grid of Blocks representing estate Map */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {["A", "B", "C", "D"].map((block) => (
                <div key={block} className="bg-slate-50 dark:bg-slate-900/50 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
                  <h5 className="text-[11px] font-bold text-slate-400 mb-3 uppercase text-center block tracking-widest border-b border-slate-150 dark:border-slate-800 pb-1">Blok {block}</h5>
                  <div className="grid grid-cols-5 gap-2 justify-items-center">
                    {Array.from({ length: 10 }).map((_, idx) => {
                      const lotNum = String(idx + 1).padStart(2, "0");
                      const lotId = `${block}-${lotNum}`;
                      
                      // Determine status dynamically based on unit stats indexes
                      const blockOffset = { A: 0, B: 10, C: 20, D: 30 }[block] || 0;
                      const lotIndex = blockOffset + idx;
                      
                      let lotStatus: "available" | "booking" | "sold" = "available";
                      if (lotIndex < selectedSiteplanProject.unitSold) {
                        lotStatus = "sold";
                      } else if (lotIndex < selectedSiteplanProject.unitSold + selectedSiteplanProject.unitBooking) {
                        lotStatus = "booking";
                      }
                      
                      let bgColor = "bg-emerald-500 hover:bg-emerald-600 text-white";
                      if (lotStatus === "sold") {
                        bgColor = "bg-rose-500 hover:bg-rose-600 text-white";
                      } else if (lotStatus === "booking") {
                        bgColor = "bg-amber-500 hover:bg-amber-600 text-slate-950 text-white";
                      }
                      
                      const isSelected = selectedSiteplanLot === lotId;
                      
                      return (
                        <button
                          key={lotId}
                          type="button"
                          onClick={() => setSelectedSiteplanLot(lotId)}
                          className={`${bgColor} ${
                            isSelected ? "ring-2 ring-blue-500 dark:ring-blue-400 scale-105" : "hover:scale-[1.08]"
                          } w-9 h-9 rounded-lg text-[9.5px] font-bold font-mono transition-transform duration-100 flex flex-col items-center justify-center relative cursor-pointer shadow-xs`}
                          title={`${lotId} (Status: ${lotStatus.toUpperCase()})`}
                        >
                          <span>{lotId}</span>
                          <span className="w-1.5 h-1.5 rounded-full bg-white/50 absolute bottom-1"></span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            {/* Interactive Detail & Manual Override Controls */}
            {selectedSiteplanLot && (
              <div className="mt-6 p-4 bg-slate-50 dark:bg-slate-950/60 rounded-xl border border-slate-150 dark:border-slate-800 flex flex-col md:flex-row items-center justify-between gap-4 animate-fade-in shadow-xs font-sans">
                <div>
                  <span className="text-[10px] text-slate-400 font-extrabold uppercase block tracking-wider">Unit Kaveling Terpilih</span>
                  <h6 className="text-[13px] font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5 mt-0.5">
                    <MapPin className="w-4 h-4 text-rose-500" />
                    Kaveling Nomor <span className="font-mono bg-rose-500/10 text-rose-600 dark:text-rose-400 px-2 py-0.5 rounded font-black text-sm">{selectedSiteplanLot}</span>
                  </h6>
                </div>
                
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mr-1">Ubah Status Kaveling:</span>
                  <button
                    onClick={() => handleToggleLotStatus(selectedSiteplanLot, "available")}
                    className="px-2.5 py-1.5 bg-emerald-500 hover:bg-emerald-600 text-white text-[10px] font-black rounded-lg cursor-pointer"
                  >
                    Set Available
                  </button>
                  <button
                    onClick={() => handleToggleLotStatus(selectedSiteplanLot, "booking")}
                    className="px-2.5 py-1.5 bg-amber-500 hover:bg-amber-600 text-slate-950 text-[10px] font-black rounded-lg cursor-pointer"
                  >
                    Set Booking UTJ
                  </button>
                  <button
                    onClick={() => handleToggleLotStatus(selectedSiteplanLot, "sold")}
                    className="px-2.5 py-1.5 bg-rose-500 hover:bg-rose-600 text-white text-[10px] font-black rounded-lg cursor-pointer"
                  >
                    Set Sold (Merah)
                  </button>
                </div>
              </div>
            )}
            
            <div className="mt-5 border-t border-slate-150 dark:border-slate-800 pt-4 flex justify-end">
              <button 
                onClick={() => { setSelectedSiteplanProject(null); setSelectedSiteplanLot(null); }}
                className="px-5 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold rounded-lg text-xs"
              >
                Tutup Siteplan
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
