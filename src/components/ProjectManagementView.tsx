import React, { useState, useEffect, useMemo } from "react";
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
  ChevronDown,
  Calculator,
  History,
  LayoutGrid,
  Table,
  CheckCheck
} from "lucide-react";
import { useCRM } from "../context/CRMContext";
import { PropertyProject, ProjectUnitType } from "../types";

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
  const { projects, addProject, deleteProject, updateProject, currentUser } = useCRM();

  const [managedProjects, setManagedProjects] = useState<PropertyProject[]>(projects);
  const [showAddProjectModal, setShowAddProjectModal] = useState(false);
  const [viewMode, setViewMode] = useState<"grid" | "table">("grid");
  const [successToast, setSuccessToast] = useState<string | null>(null);

  // Search & Filter & Sort state
  const [searchQuery, setSearchQuery] = useState("");
  const [filterLocation, setFilterLocation] = useState("All");
  const [filterStatus, setFilterStatus] = useState("All");
  const [sortBy, setSortBy] = useState("none");

  // Mortgage (KPR) Simulator state
  const [selectedKprProject, setSelectedKprProject] = useState<PropertyProject | null>(null);
  const [selectedKprUnitType, setSelectedKprUnitType] = useState<ProjectUnitType | null>(null);
  const [kprDpPercent, setKprDpPercent] = useState(10);
  const [kprInterestRate, setKprInterestRate] = useState(6.5);
  const [kprTenorYears, setKprTenorYears] = useState(15);

  const activeKprPrice = useMemo(() => {
    if (selectedKprUnitType && selectedKprUnitType.price > 0) {
      return selectedKprUnitType.price;
    }
    return selectedKprProject?.priceStart || 0;
  }, [selectedKprProject, selectedKprUnitType]);

  const kprMonthlyInstallment = useMemo(() => {
    if (!selectedKprProject || activeKprPrice <= 0) return 0;
    const principal = activeKprPrice - (activeKprPrice * kprDpPercent) / 100;
    const monthlyRate = (kprInterestRate / 100) / 12;
    const totalMonths = kprTenorYears * 12;
    if (monthlyRate === 0) {
      return principal / totalMonths;
    }
    return (principal * monthlyRate * Math.pow(1 + monthlyRate, totalMonths)) / (Math.pow(1 + monthlyRate, totalMonths) - 1);
  }, [selectedKprProject, activeKprPrice, kprDpPercent, kprInterestRate, kprTenorYears]);

  // Stock logs state & helper
  const [stockLogs, setStockLogs] = useState<any[]>(() => {
    const saved = localStorage.getItem("crm_stock_update_logs");
    return saved ? JSON.parse(saved) : [];
  });

  const addStockLog = (projectName: string, changeType: string, prevVal: number, newVal: number) => {
    const newLog = {
      id: "log-" + Date.now(),
      projectName,
      changeType,
      prevVal,
      newVal,
      timestamp: new Date().toLocaleString("id-ID", { timeZone: "Asia/Jakarta" }),
      updatedBy: currentUser?.name || "Anda"
    };
    setStockLogs(prev => {
      const updated = [newLog, ...prev].slice(0, 100);
      localStorage.setItem("crm_stock_update_logs", JSON.stringify(updated));
      return updated;
    });
  };

  // Unique list of locations dynamically extracted
  const locations = useMemo(() => {
    const locs = managedProjects.map(p => p.location);
    return ["All", ...Array.from(new Set(locs))];
  }, [managedProjects]);

  // High performance filtered and sorted projects
  const filteredProjects = useMemo(() => {
    let result = [...managedProjects];

    // Search query matching name, location, and description
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      result = result.filter(p => 
        p.name.toLowerCase().includes(query) || 
        p.location.toLowerCase().includes(query) || 
        p.description.toLowerCase().includes(query)
      );
    }

    // Location filter match
    if (filterLocation !== "All") {
      result = result.filter(p => p.location === filterLocation);
    }

    // Stock Status filter match
    if (filterStatus !== "All") {
      if (filterStatus === "Available") {
        result = result.filter(p => p.unitAvailable > 0);
      } else if (filterStatus === "Best Seller") {
        result = result.filter(p => (p.unitSold / p.totalUnits) >= 0.5);
      } else if (filterStatus === "Sold Out") {
        result = result.filter(p => p.unitAvailable === 0);
      }
    }

    // Sort matching order selected
    if (sortBy === "price-asc") {
      result.sort((a, b) => a.priceStart - b.priceStart);
    } else if (sortBy === "price-desc") {
      result.sort((a, b) => b.priceStart - a.priceStart);
    } else if (sortBy === "sales-rate") {
      result.sort((a, b) => {
        const rateA = a.unitSold / a.totalUnits;
        const rateB = b.unitSold / b.totalUnits;
        return rateB - rateA;
      });
    } else if (sortBy === "name-asc") {
      result.sort((a, b) => a.name.localeCompare(b.name));
    }

    return result;
  }, [managedProjects, searchQuery, filterLocation, filterStatus, sortBy]);

  // Mortgage installment annuity formula helper
  const calculateKpr = (price: number) => {
    const dpAmount = price * (kprDpPercent / 100);
    const loanAmount = price - dpAmount;
    const monthlyRate = (kprInterestRate / 100) / 12;
    const totalMonths = kprTenorYears * 12;
    
    let monthlyInstallment = 0;
    if (monthlyRate > 0) {
      monthlyInstallment = (loanAmount * monthlyRate) / (1 - Math.pow(1 + monthlyRate, -totalMonths));
    } else {
      monthlyInstallment = loanAmount / totalMonths;
    }
    
    return {
      dpAmount,
      loanAmount,
      monthlyInstallment,
      totalMonths
    };
  };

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
    
    // Dispatch onto global state & immediately adjust modal viewer scope & local state
    setManagedProjects(prev => prev.map(p => p.id === updatedProj.id ? updatedProj : p));
    updateProject(updatedProj);
    setSelectedSiteplanProject(updatedProj);

    // Record stock changes log
    const labelMap = { available: "Tersedia", booking: "Hold/Booking", sold: "Sold/Terjual" };
    addStockLog(selectedSiteplanProject.name, `Lot ${lotId} (${labelMap[currentStatus]} -> ${labelMap[targetStatus]})`, 1, 1);
  };

  // Delete project confirmation state
  const [deleteConfirmation, setDeleteConfirmation] = useState<{
    isOpen: boolean;
    projectId?: string;
    projectName?: string;
  }>({
    isOpen: false,
  });

  interface FormUnitType {
    id: string;
    name: string;
    price: number;
    buildingArea?: number;
    surfaceArea?: number;
  }

  const [newProject, setNewProject] = useState<{
    name: string;
    location: string;
    unitTypes: FormUnitType[];
    totalUnits: number;
    unitAvailable: number;
    unitBooking: number;
    unitSold: number;
    priceStart: number;
    description: string;
  }>({
    name: "",
    location: "",
    unitTypes: [
      { id: "ut-new-1", name: "Tipe 45 (Standard)", price: 550000000, buildingArea: 45, surfaceArea: 72 },
      { id: "ut-new-2", name: "Tipe 60 (Deluxe)", price: 750000000, buildingArea: 60, surfaceArea: 90 },
    ],
    totalUnits: 50,
    unitAvailable: 50,
    unitBooking: 0,
    unitSold: 0,
    priceStart: 550000000,
    description: "",
  });

  const handleCreateProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProject.name || !newProject.location) return;

    const available = Math.max(0, Number(newProject.unitAvailable) || 0);
    const booking = Math.max(0, Number(newProject.unitBooking) || 0);
    const sold = Math.max(0, Number(newProject.unitSold) || 0);
    const calculatedTotal = available + booking + sold > 0 ? available + booking + sold : (Number(newProject.totalUnits) || 50);

    const validUnitTypes = newProject.unitTypes.filter(u => u.name.trim().length > 0);
    const resolvedUnitTypes: ProjectUnitType[] = validUnitTypes.length > 0
      ? validUnitTypes.map(u => ({
          id: u.id || `ut-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
          name: u.name.trim(),
          price: Math.max(0, Number(u.price) || 0),
          buildingArea: u.buildingArea ? Number(u.buildingArea) : undefined,
          surfaceArea: u.surfaceArea ? Number(u.surfaceArea) : undefined,
        }))
      : [{ id: `ut-${Date.now()}-1`, name: "Tipe Standard", price: Number(newProject.priceStart) || 500000000 }];

    const minPrice = resolvedUnitTypes.length > 0
      ? Math.min(...resolvedUnitTypes.map(u => u.price || 0))
      : (Number(newProject.priceStart) || 500000000);

    const added: PropertyProject = {
      id: "proj-" + Date.now(),
      name: newProject.name.trim(),
      location: newProject.location.trim(),
      unitTypes: resolvedUnitTypes,
      typeUnits: resolvedUnitTypes.map(u => u.name),
      totalUnits: calculatedTotal,
      unitAvailable: available,
      unitBooking: booking,
      unitSold: sold,
      priceStart: minPrice,
      priceListUrl: "#",
      marketingKitUrl: "#",
      description: newProject.description || "Residensial eksklusif modern.",
    };

    setManagedProjects(prev => [...prev, added]);
    addProject(added);
    addStockLog(added.name, "Pendaftaran Proyek Baru", 0, calculatedTotal);
    setSuccessToast(`Proyek baru "${added.name}" berhasil didaftarkan dengan ${resolvedUnitTypes.length} tipe unit & harga berbeda!`);
    setTimeout(() => setSuccessToast(null), 4000);
    setShowAddProjectModal(false);
    // Reset State
    setNewProject({
      name: "",
      location: "",
      unitTypes: [
        { id: "ut-new-1", name: "Tipe 45 (Standard)", price: 550000000, buildingArea: 45, surfaceArea: 72 },
        { id: "ut-new-2", name: "Tipe 60 (Deluxe)", price: 750000000, buildingArea: 60, surfaceArea: 90 },
      ],
      totalUnits: 50,
      unitAvailable: 50,
      unitBooking: 0,
      unitSold: 0,
      priceStart: 550000000,
      description: "",
    });
  };

  // Edit Project state & handlers
  const [projectToEdit, setProjectToEdit] = useState<{
    id: string;
    name: string;
    location: string;
    unitTypes: FormUnitType[];
    totalUnits: number;
    unitAvailable: number;
    unitBooking: number;
    unitSold: number;
    priceStart: number;
    description: string;
    priceListUrl: string;
    marketingKitUrl: string;
  } | null>(null);

  const handleOpenEditModal = (proj: PropertyProject) => {
    const resolvedUnitTypes: FormUnitType[] = (proj.unitTypes && proj.unitTypes.length > 0)
      ? proj.unitTypes.map(u => ({ ...u }))
      : (proj.typeUnits && proj.typeUnits.length > 0)
        ? proj.typeUnits.map((t, idx) => ({
            id: `ut-${proj.id}-${idx + 1}`,
            name: t,
            price: proj.priceStart || 500000000,
            buildingArea: undefined,
            surfaceArea: undefined,
          }))
        : [{ id: `ut-${proj.id}-1`, name: "Unit Standar", price: proj.priceStart || 500000000 }];

    setProjectToEdit({
      id: proj.id,
      name: proj.name,
      location: proj.location,
      unitTypes: resolvedUnitTypes,
      totalUnits: proj.totalUnits,
      unitAvailable: proj.unitAvailable,
      unitBooking: proj.unitBooking,
      unitSold: proj.unitSold,
      priceStart: proj.priceStart,
      description: proj.description || "",
      priceListUrl: proj.priceListUrl || "",
      marketingKitUrl: proj.marketingKitUrl || "",
    });
  };

  const handleUpdateProjectSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectToEdit) return;

    const available = Math.max(0, Number(projectToEdit.unitAvailable) || 0);
    const booking = Math.max(0, Number(projectToEdit.unitBooking) || 0);
    const sold = Math.max(0, Number(projectToEdit.unitSold) || 0);
    const calculatedTotal = available + booking + sold;

    const existing = managedProjects.find((p) => p.id === projectToEdit.id);

    const validUnitTypes = projectToEdit.unitTypes.filter(u => u.name.trim().length > 0);
    const resolvedUnitTypes: ProjectUnitType[] = validUnitTypes.length > 0
      ? validUnitTypes.map(u => ({
          id: u.id || `ut-${projectToEdit.id}-${Math.random().toString(36).substring(2, 7)}`,
          name: u.name.trim(),
          price: Math.max(0, Number(u.price) || 0),
          buildingArea: u.buildingArea ? Number(u.buildingArea) : undefined,
          surfaceArea: u.surfaceArea ? Number(u.surfaceArea) : undefined,
        }))
      : (existing?.unitTypes || [{ id: `ut-${projectToEdit.id}-1`, name: "Unit Standar", price: projectToEdit.priceStart || 500000000 }]);

    const minPrice = resolvedUnitTypes.length > 0
      ? Math.min(...resolvedUnitTypes.map(u => u.price || 0))
      : (Number(projectToEdit.priceStart) || 500000000);

    const updated: PropertyProject = {
      ...(existing || {}),
      id: projectToEdit.id,
      name: projectToEdit.name.trim(),
      location: projectToEdit.location.trim(),
      unitTypes: resolvedUnitTypes,
      typeUnits: resolvedUnitTypes.map(u => u.name),
      totalUnits: calculatedTotal,
      unitAvailable: available,
      unitBooking: booking,
      unitSold: sold,
      priceStart: minPrice,
      description: projectToEdit.description.trim(),
      priceListUrl: projectToEdit.priceListUrl || existing?.priceListUrl || "#",
      marketingKitUrl: projectToEdit.marketingKitUrl || existing?.marketingKitUrl || "#",
    };

    // Instant optimistic update
    setManagedProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    updateProject(updated);

    if (existing) {
      if (existing.unitAvailable !== available) {
        addStockLog(updated.name, "Stok Tersedia (Diedit Manual)", existing.unitAvailable, available);
      }
      if (existing.unitBooking !== booking) {
        addStockLog(updated.name, "Stok Booking (Diedit Manual)", existing.unitBooking, booking);
      }
      if (existing.unitSold !== sold) {
        addStockLog(updated.name, "Stok Terjual (Diedit Manual)", existing.unitSold, sold);
      }
      if (
        existing.name !== updated.name ||
        existing.location !== updated.location ||
        existing.priceStart !== updated.priceStart
      ) {
        addStockLog(updated.name, "Data Profil Proyek Diperbarui", existing.priceStart, updated.priceStart);
      }
    }

    setSuccessToast(`Data proyek "${updated.name}" dengan ${resolvedUnitTypes.length} tipe unit berhasil disimpan!`);
    setTimeout(() => setSuccessToast(null), 4000);
    setProjectToEdit(null);
  };

  // Quick interactive Stock Counters
  const adjustStock = (projId: string, type: 'available' | 'booking' | 'sold', dir: 'up' | 'down') => {
    const updatedProj = managedProjects.find(p => p.id === projId);
    if (!updatedProj) return;

    let available = updatedProj.unitAvailable;
    let booking = updatedProj.unitBooking;
    let sold = updatedProj.unitSold;
    
    const prevValue = type === 'available' ? available : type === 'booking' ? booking : sold;

    if (type === 'available') {
      available = dir === 'up' ? available + 1 : Math.max(0, available - 1);
    } else if (type === 'booking') {
      booking = dir === 'up' ? booking + 1 : Math.max(0, booking - 1);
    } else if (type === 'sold') {
      sold = dir === 'up' ? sold + 1 : Math.max(0, sold - 1);
    }

    // Keep total units consistent
    const totalUnits = available + booking + sold;
    const newValue = type === 'available' ? available : type === 'booking' ? booking : sold;

    const finalProj: PropertyProject = {
      ...updatedProj,
      unitAvailable: available,
      unitBooking: booking,
      unitSold: sold,
      totalUnits // auto recalculate
    };

    setManagedProjects((prev) => prev.map((p) => (p.id === projId ? finalProj : p)));
    updateProject(finalProj);

    // Record stock changes log
    const labelMap = { available: "Tersedia", booking: "Hold/Booking", sold: "Sold/Terjual" };
    addStockLog(updatedProj.name, `Stok ${labelMap[type]} (${dir === 'up' ? 'Bertambah' : 'Berkurang'})`, prevValue, newValue);
  };

  // Direct numeric input edit for instant stock update
  const handleDirectStockChange = (projId: string, type: 'available' | 'booking' | 'sold', rawVal: number) => {
    const updatedProj = managedProjects.find(p => p.id === projId);
    if (!updatedProj) return;

    const prevValue = type === 'available' ? updatedProj.unitAvailable : type === 'booking' ? updatedProj.unitBooking : updatedProj.unitSold;
    const newValue = Math.max(0, rawVal || 0);
    if (prevValue === newValue) return;

    const available = type === 'available' ? newValue : updatedProj.unitAvailable;
    const booking = type === 'booking' ? newValue : updatedProj.unitBooking;
    const sold = type === 'sold' ? newValue : updatedProj.unitSold;
    const totalUnits = available + booking + sold;

    const finalProj: PropertyProject = {
      ...updatedProj,
      unitAvailable: available,
      unitBooking: booking,
      unitSold: sold,
      totalUnits
    };

    setManagedProjects((prev) => prev.map((p) => (p.id === projId ? finalProj : p)));
    updateProject(finalProj);

    const labelMap = { available: "Tersedia", booking: "Hold/Booking", sold: "Sold/Terjual" };
    addStockLog(updatedProj.name, `Stok ${labelMap[type]} (Diubah Langsung)`, prevValue, newValue);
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
      </div>      {/* FILTER & SORT PANEL */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl shadow-xs space-y-4 text-left">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <span className="p-2 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 rounded-xl">
              <SlidersHorizontal className="w-4 h-4" />
            </span>
            <div className="text-left">
              <h3 className="text-xs font-black text-slate-800 dark:text-slate-200 uppercase tracking-wider">
                Filter & Urutkan Proyek
              </h3>
              <p className="text-[10px] text-slate-450 mt-0.5 font-semibold">
                Saring lokasi, status persediaan kaveling, dan pilih tampilan kartu atau tabel master.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 w-full lg:w-auto">
            {/* View Mode Toggle */}
            <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                className={`px-3 py-1.5 text-xs font-bold rounded-lg flex items-center gap-1.5 transition-all cursor-pointer ${
                  viewMode === "grid"
                    ? "bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs"
                    : "text-slate-500 hover:text-slate-800 dark:text-slate-400"
                }`}
                title="Tampilan Kartu Bento"
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Kartu Bento</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode("table")}
                className={`px-3 py-1.5 text-xs font-bold rounded-lg flex items-center gap-1.5 transition-all cursor-pointer ${
                  viewMode === "table"
                    ? "bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs"
                    : "text-slate-500 hover:text-slate-800 dark:text-slate-400"
                }`}
                title="Tampilan Tabel Master Persediaan Stok"
              >
                <Table className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Tabel Master</span>
              </button>
            </div>

            {/* Search Input */}
            <div className="relative flex-1 sm:w-48 lg:w-56">
              <span className="absolute inset-y-0 left-0 flex items-center pl-2.5 pointer-events-none text-slate-400">
                <Search className="w-3.5 h-3.5" />
              </span>
              <input
                type="text"
                placeholder="Cari nama/lokasi..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-2.5 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-250 dark:border-slate-850 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>

            {/* Location Filter */}
            <select
              value={filterLocation}
              onChange={(e) => setFilterLocation(e.target.value)}
              className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-250 dark:border-slate-850 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300 focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer"
            >
              <option value="All">Semua Lokasi</option>
              {locations.map(loc => (
                <option key={loc} value={loc}>{loc}</option>
              ))}
            </select>

            {/* Status Filter */}
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-250 dark:border-slate-850 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300 focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer"
            >
              <option value="All">Semua Status</option>
              <option value="Available">Tersedia (Ready Stock)</option>
              <option value="Best Seller">Best Seller (Terjual ≥ 50%)</option>
              <option value="Sold Out">Sudah Habis Terjual</option>
            </select>

            {/* Sort Order */}
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-250 dark:border-slate-850 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300 focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer"
            >
              <option value="none">Urutan Standard</option>
              <option value="price-asc">Harga: Terendah ke Tinggi</option>
              <option value="price-desc">Harga: Tertinggi ke Rendah</option>
              <option value="sales-rate">Penjualan: Terbanyak %</option>
              <option value="name-asc">Nama Proyek: A - Z</option>
            </select>
          </div>
        </div>
      </div>

      {/* SUCCESS TOAST BANNER */}
      {successToast && (
        <div className="p-4 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-700/60 rounded-2xl flex items-center justify-between text-emerald-800 dark:text-emerald-200 text-xs font-bold shadow-md animate-fade-in">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0">
              <CheckCheck className="w-4 h-4" />
            </div>
            <span>{successToast}</span>
          </div>
          <button
            onClick={() => setSuccessToast(null)}
            className="p-1 text-emerald-600 hover:text-emerald-900 dark:text-emerald-400 dark:hover:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 rounded-lg cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Project Listing: Grid or Table View */}
      {filteredProjects.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-12 rounded-2xl text-center space-y-3">
          <AlertCircle className="w-12 h-12 text-slate-400 mx-auto animate-bounce" />
          <h4 className="text-sm font-bold text-slate-700 dark:text-slate-300">Proyek Tidak Ditemukan</h4>
          <p className="text-xs text-slate-450 max-w-md mx-auto leading-relaxed">Kami tidak dapat menemukan proyek properti yang cocok dengan filter atau kata kunci pencarian Anda. Silakan coba sesuaikan filter Anda.</p>
          <button 
            onClick={() => { setSearchQuery(""); setFilterLocation("All"); setFilterStatus("All"); setSortBy("none"); }}
            className="px-4 py-1.5 bg-blue-800 hover:bg-blue-900 text-white rounded-lg text-xs font-bold transition-all shadow-xs cursor-pointer"
          >
            Reset Semua Filter
          </button>
        </div>
      ) : viewMode === "grid" ? (
        /* BENTO CARDS VIEW */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredProjects.map((proj) => {
            const pic = projectPhotos[managedProjects.findIndex(p => p.id === proj.id) % projectPhotos.length] || projectPhotos[0];
            const percentSold = proj.totalUnits > 0 ? Math.round((proj.unitSold / proj.totalUnits) * 100) : 0;

            return (
              <div 
                key={proj.id} 
                className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden flex flex-col justify-between hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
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
                  <span className="absolute top-3 right-3 px-2 py-0.5 bg-blue-800 text-white font-mono text-[9px] font-bold rounded shadow-xs">
                    {percentSold}% Terjual
                  </span>
                </div>

                {/* Info Detail block */}
                <div className="p-4 flex-1 flex flex-col justify-between space-y-4">
                  
                  {/* Title and descriptions with CLEAR Prominent Edit Button */}
                  <div className="space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="font-bold text-slate-900 dark:text-slate-100 text-sm tracking-tight">{proj.name}</h4>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleOpenEditModal(proj)}
                          className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/60 dark:hover:bg-blue-900/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/80 rounded-lg text-xs font-bold flex items-center gap-1 transition-all cursor-pointer shadow-2xs active:scale-95"
                          title="Edit Seluruh Data Proyek & Alokasi Stok"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteConfirmation({
                            isOpen: true,
                            projectId: proj.id,
                            projectName: proj.name
                          })}
                          className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg transition-colors shrink-0 cursor-pointer"
                          title="Hapus Project"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <p className="text-[10px] text-slate-400 flex items-center gap-1 font-semibold">
                      <MapPin className="w-3 h-3 text-red-500 shrink-0" />
                      {proj.location}
                    </p>
                    <p className="text-[10.5px] text-slate-500 dark:text-slate-405 leading-relaxed italic line-clamp-2 pt-1">
                      "{proj.description}"
                    </p>
                  </div>

                  {/* Segmented Stock Distribution bar */}
                  <div className="space-y-1.5 pt-1 text-left">
                    <div className="flex justify-between text-[8px] font-extrabold text-slate-400 uppercase tracking-widest">
                      <span>Peta Proporsi Stok ({proj.totalUnits} Total Unit)</span>
                      <span className="font-mono text-[9.5px] text-slate-500 font-extrabold">{percentSold}% Terjual</span>
                    </div>
                    <div className="w-full h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden flex shadow-inner">
                      {proj.unitSold > 0 && proj.totalUnits > 0 && (
                        <div 
                          style={{ width: `${(proj.unitSold / proj.totalUnits) * 100}%` }}
                          className="bg-rose-500 h-full transition-all duration-300 border-r border-white/10"
                          title={`Terjual: ${proj.unitSold} unit`}
                        />
                      )}
                      {proj.unitBooking > 0 && proj.totalUnits > 0 && (
                        <div 
                          style={{ width: `${(proj.unitBooking / proj.totalUnits) * 100}%` }}
                          className="bg-amber-500 h-full transition-all duration-300 border-r border-white/10 animate-pulse"
                          title={`Booking Hold: ${proj.unitBooking} unit`}
                        />
                      )}
                      {proj.unitAvailable > 0 && proj.totalUnits > 0 && (
                        <div 
                          style={{ width: `${(proj.unitAvailable / proj.totalUnits) * 100}%` }}
                          className="bg-emerald-500 h-full transition-all duration-300"
                          title={`Tersedia: ${proj.unitAvailable} unit`}
                        />
                      )}
                    </div>
                    <div className="flex items-center justify-between text-[8px] font-bold text-slate-400 uppercase tracking-tight">
                      <span className="flex items-center gap-0.5"><span className="w-1.5 h-1.5 rounded-full bg-rose-500" /> Akad ({proj.unitSold})</span>
                      <span className="flex items-center gap-0.5"><span className="w-1.5 h-1.5 rounded-full bg-amber-500" /> Hold ({proj.unitBooking})</span>
                      <span className="flex items-center gap-0.5"><span className="w-1.5 h-1.5 rounded-full bg-emerald-500" /> Ready ({proj.unitAvailable})</span>
                    </div>
                  </div>

                  {/* Micro Stock Progress meters with Clickable Triggers & DIRECT NUMERIC INPUT */}
                  <div className="space-y-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
                    <div className="flex items-center justify-between">
                      <h5 className="text-[10px] text-slate-400 uppercase font-extrabold tracking-wider block text-left">Manajemen Stock Kaveling</h5>
                      <button
                        type="button"
                        onClick={() => handleOpenEditModal(proj)}
                        className="text-[10px] font-bold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 cursor-pointer"
                        title="Buka form edit stok kaveling lengkap"
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>Form Edit Stok</span>
                      </button>
                    </div>
                    
                    {/* Stock counter 1: Available */}
                    <div className="flex items-center justify-between text-xs font-medium">
                      <span className="text-slate-600 dark:text-slate-400">Available Stock</span>
                      <div className="flex items-center gap-1.5 font-bold font-mono text-slate-850 dark:text-slate-200">
                        <button 
                          type="button"
                          onClick={() => adjustStock(proj.id, 'available', 'down')}
                          className="w-7 h-7 text-sm bg-slate-100 dark:bg-slate-800 hover:bg-blue-100 hover:text-blue-600 rounded-lg flex items-center justify-center font-bold active:scale-90 transition-transform cursor-pointer text-slate-800 dark:text-slate-200"
                          title="Kurangi Stock"
                        >-</button>
                        <input
                          type="number"
                          min={0}
                          value={proj.unitAvailable}
                          onChange={(e) => handleDirectStockChange(proj.id, 'available', parseInt(e.target.value) || 0)}
                          className="w-14 text-center py-1 px-1 rounded-lg border border-slate-200 dark:border-slate-750 bg-white dark:bg-slate-950 font-bold font-mono text-xs text-emerald-600 dark:text-emerald-400 focus:outline-none focus:ring-1 focus:ring-emerald-500 shadow-2xs"
                          title="Ketik langsung angka stok tersedia di sini"
                        />
                        <button 
                          type="button"
                          onClick={() => adjustStock(proj.id, 'available', 'up')}
                          className="w-7 h-7 text-sm bg-slate-100 dark:bg-slate-800 hover:bg-blue-100 hover:text-blue-600 rounded-lg flex items-center justify-center font-bold active:scale-90 transition-transform cursor-pointer text-slate-800 dark:text-slate-200"
                          title="Tambah Stock"
                        >+</button>
                      </div>
                    </div>

                    {/* Stock counter 2: Booking */}
                    <div className="flex items-center justify-between text-xs font-medium">
                      <span className="text-slate-600 dark:text-slate-400">Booking Hold (UTJ)</span>
                      <div className="flex items-center gap-1.5 font-bold font-mono text-slate-850 dark:text-slate-200">
                        <button 
                          type="button"
                          onClick={() => adjustStock(proj.id, 'booking', 'down')}
                          className="w-7 h-7 text-sm bg-slate-100 dark:bg-slate-800 hover:bg-orange-100 hover:text-orange-600 rounded-lg flex items-center justify-center font-bold active:scale-90 transition-transform cursor-pointer text-slate-800 dark:text-slate-200"
                          title="Kurangi Booking"
                        >-</button>
                        <input
                          type="number"
                          min={0}
                          value={proj.unitBooking}
                          onChange={(e) => handleDirectStockChange(proj.id, 'booking', parseInt(e.target.value) || 0)}
                          className="w-14 text-center py-1 px-1 rounded-lg border border-slate-200 dark:border-slate-750 bg-white dark:bg-slate-950 font-bold font-mono text-xs text-amber-600 dark:text-amber-400 focus:outline-none focus:ring-1 focus:ring-amber-500 shadow-2xs"
                          title="Ketik langsung angka stok booking di sini"
                        />
                        <button 
                          type="button"
                          onClick={() => adjustStock(proj.id, 'booking', 'up')}
                          className="w-7 h-7 text-sm bg-slate-100 dark:bg-slate-800 hover:bg-orange-100 hover:text-orange-600 rounded-lg flex items-center justify-center font-bold active:scale-90 transition-transform cursor-pointer text-slate-800 dark:text-slate-200"
                          title="Tambah Booking"
                        >+</button>
                      </div>
                    </div>

                    {/* Stock counter 3: Sold */}
                    <div className="flex items-center justify-between text-xs font-medium">
                      <span className="text-slate-600 dark:text-slate-400">Sold Out (Akad/Lunas)</span>
                      <div className="flex items-center gap-1.5 font-bold font-mono text-slate-850 dark:text-slate-200">
                        <button 
                          type="button"
                          onClick={() => adjustStock(proj.id, 'sold', 'down')}
                          className="w-7 h-7 text-sm bg-slate-100 dark:bg-slate-800 hover:bg-green-150 hover:text-green-650 rounded-lg flex items-center justify-center font-bold active:scale-90 transition-transform cursor-pointer text-slate-800 dark:text-slate-200"
                          title="Kurangi Terjual"
                        >-</button>
                        <input
                          type="number"
                          min={0}
                          value={proj.unitSold}
                          onChange={(e) => handleDirectStockChange(proj.id, 'sold', parseInt(e.target.value) || 0)}
                          className="w-14 text-center py-1 px-1 rounded-lg border border-slate-200 dark:border-slate-750 bg-white dark:bg-slate-950 font-bold font-mono text-xs text-rose-600 dark:text-rose-400 focus:outline-none focus:ring-1 focus:ring-rose-500 shadow-2xs"
                          title="Ketik langsung angka stok terjual di sini"
                        />
                        <button 
                          type="button"
                          onClick={() => adjustStock(proj.id, 'sold', 'up')}
                          className="w-7 h-7 text-sm bg-slate-100 dark:bg-slate-800 hover:bg-green-150 hover:text-green-650 rounded-lg flex items-center justify-center font-bold active:scale-90 transition-transform cursor-pointer text-slate-800 dark:text-slate-200"
                          title="Tambah Terjual"
                        >+</button>
                      </div>
                    </div>

                  </div>

                  {/* Sub-units types list details with individual prices */}
                  <div className="p-3 bg-slate-50 dark:bg-slate-950/40 rounded-xl border border-slate-150 dark:border-slate-800 text-[10.5px] space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="block font-bold text-slate-400 uppercase tracking-widest text-[9px] text-left">
                        Daftar Tipe Unit & Harga:
                      </span>
                      <span className="text-[9px] font-bold text-blue-600 dark:text-blue-400 font-mono">
                        {(proj.unitTypes?.length || proj.typeUnits.length)} Pilihan Tipe
                      </span>
                    </div>
                    
                    <div className="space-y-1.5 max-h-36 overflow-y-auto pr-0.5">
                      {((proj.unitTypes && proj.unitTypes.length > 0) 
                        ? proj.unitTypes 
                        : (proj.typeUnits || []).map((t, idx) => ({ id: `t-${idx}`, name: t, price: proj.priceStart, buildingArea: undefined, surfaceArea: undefined }))
                      ).map((typeItem, i) => (
                        <div 
                          key={typeItem.id || i}
                          className="flex items-center justify-between p-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 shadow-2xs"
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="w-1.5 h-1.5 rounded-full bg-blue-500 shrink-0" />
                            <span className="font-bold text-slate-800 dark:text-slate-200 text-xs truncate">
                              {typeItem.name}
                            </span>
                            {(typeItem.buildingArea || typeItem.surfaceArea) && (
                              <span className="text-[9px] text-slate-400 font-medium shrink-0">
                                ({typeItem.buildingArea ? `LB ${typeItem.buildingArea}` : ''}{typeItem.buildingArea && typeItem.surfaceArea ? '/' : ''}{typeItem.surfaceArea ? `LT ${typeItem.surfaceArea}` : ''} m²)
                              </span>
                            )}
                          </div>
                          <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 text-xs shrink-0 ml-2">
                            Rp {(typeItem.price >= 1000000000 
                              ? (typeItem.price / 1000000000).toFixed(2).replace(/\.?0+$/, '') + ' M' 
                              : (typeItem.price / 1000000).toFixed(0) + ' Jt')}
                          </span>
                        </div>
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

                    {/* Dynamic KPR Simulator trigger */}
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedKprProject(proj);
                        setSelectedKprUnitType(proj.unitTypes?.[0] || null);
                        setKprDpPercent(10);
                        setKprInterestRate(6.5);
                        setKprTenorYears(15);
                      }}
                      className="w-full mt-2 py-2 px-3 bg-emerald-500/10 hover:bg-emerald-555/20 border border-emerald-500/25 text-emerald-600 dark:text-emerald-400 text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all cursor-pointer shadow-xs"
                    >
                      <DollarSign className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      <span>🧮 Simulasi KPR & Estimasi Angsuran</span>
                    </button>
                  </div>

                </div>

                {/* Card Action footer with Edit Proyek & Stok button */}
                <div className="p-3 bg-slate-50 dark:bg-slate-950/40 border-t border-slate-100 dark:border-slate-800 flex gap-2 shrink-0">
                  <button
                    onClick={() => handleOpenEditModal(proj)}
                    className="flex-1 py-2 px-2.5 bg-blue-600 hover:bg-blue-700 text-white text-[10.5px] font-bold rounded-lg flex items-center justify-center gap-1.5 shadow-xs cursor-pointer transition-transform active:scale-95"
                    title="Edit Profil & Persediaan Stok Proyek"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit Proyek & Stok</span>
                  </button>
                  <button
                    onClick={() => setSelectedPriceListProject(proj)}
                    className="py-2 px-2.5 bg-white dark:bg-slate-900 border border-slate-250 dark:border-slate-800 text-[10px] font-bold rounded-lg hover:bg-slate-100 dark:hover:bg-slate-850 text-slate-700 dark:text-slate-300 flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
                    title="Price List PDF"
                  >
                    <FileText className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                    <span>Price List</span>
                  </button>
                  <button
                    onClick={() => {
                      setSelectedMarketingKitProject(proj);
                      setActiveMarketingKitTab("Flyer");
                    }}
                    className="py-2 px-2.5 bg-white dark:bg-slate-900 border border-slate-250 dark:border-slate-800 text-[10px] font-bold rounded-lg hover:bg-slate-100 dark:hover:bg-slate-850 text-slate-700 dark:text-slate-300 flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
                    title="Marketing Kit"
                  >
                    <ImageIcon className="w-3.5 h-3.5 text-orange-500 shrink-0" />
                    <span>Kit</span>
                  </button>
                </div>

              </div>
            );
          })}
        </div>
      ) : (
        /* MASTER TABLE INVENTORY VIEW */
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden text-left">
          <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Table className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>Tabel Master Persediaan Stok Kaveling</span>
              </h3>
              <p className="text-[10px] text-slate-450 mt-0.5">
                Ketik langsung angka persediaan pada kolom stok atau tekan tombol edit untuk mengubah data lengkap proyek.
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 text-xs font-mono font-bold self-start sm:self-auto">
              Total {filteredProjects.length} Proyek
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/75 dark:bg-slate-950/50 border-b border-slate-200 dark:border-slate-800 text-[10px] text-slate-450 uppercase tracking-widest font-black">
                  <th className="py-3 px-3.5">Proyek & Lokasi</th>
                  <th className="py-3 px-3">Tipe Unit</th>
                  <th className="py-3 px-3">Harga Mulai</th>
                  <th className="py-3 px-2 text-center text-emerald-600 dark:text-emerald-400">Ready Stock</th>
                  <th className="py-3 px-2 text-center text-amber-600 dark:text-amber-400">Booking (UTJ)</th>
                  <th className="py-3 px-2 text-center text-rose-600 dark:text-rose-400">Sold (Terjual)</th>
                  <th className="py-3 px-2 text-center">Total Kaveling</th>
                  <th className="py-3 px-3 text-center">% Terjual</th>
                  <th className="py-3 px-4 text-center">Aksi / Pengelolaan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-medium">
                {filteredProjects.map((proj) => {
                  const percentSold = proj.totalUnits > 0 ? Math.round((proj.unitSold / proj.totalUnits) * 100) : 0;
                  return (
                    <tr key={proj.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-950/40 transition-colors">
                      <td className="py-3 px-3.5">
                        <div className="font-bold text-slate-900 dark:text-slate-100 text-xs">{proj.name}</div>
                        <div className="text-[10px] text-slate-450 flex items-center gap-1 mt-0.5">
                          <MapPin className="w-3 h-3 text-red-500 shrink-0" />
                          <span>{proj.location}</span>
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex flex-col gap-1 max-w-[220px]">
                          {((proj.unitTypes && proj.unitTypes.length > 0)
                            ? proj.unitTypes
                            : (proj.typeUnits || []).map((t, idx) => ({ id: `t-${idx}`, name: t, price: proj.priceStart }))
                          ).map((t, idx) => (
                            <div key={idx} className="flex items-center justify-between gap-1.5 px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px]">
                              <span className="font-semibold text-slate-700 dark:text-slate-300 truncate">
                                {t.name}
                              </span>
                              <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 shrink-0 text-[10px]">
                                Rp {(t.price >= 1000000000 
                                  ? (t.price / 1000000000).toFixed(2).replace(/\.?0+$/, '') + ' M' 
                                  : (t.price / 1000000).toFixed(0) + ' Jt')}
                              </span>
                            </div>
                          ))}
                        </div>
                      </td>
                      <td className="py-3 px-3 font-mono font-bold text-emerald-600 dark:text-emerald-400">
                        Rp {(proj.priceStart / 1000000).toFixed(0)} Jt
                      </td>
                      <td className="py-3 px-2 text-center">
                        <div className="inline-flex items-center gap-1 font-mono">
                          <button
                            type="button"
                            onClick={() => adjustStock(proj.id, 'available', 'down')}
                            className="w-5 h-5 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 font-bold flex items-center justify-center cursor-pointer text-xs"
                          >-</button>
                          <input
                            type="number"
                            min={0}
                            value={proj.unitAvailable}
                            onChange={(e) => handleDirectStockChange(proj.id, 'available', parseInt(e.target.value) || 0)}
                            className="w-12 text-center py-1 px-1 rounded border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-950 text-emerald-700 dark:text-emerald-300 font-bold font-mono text-xs focus:ring-1 focus:ring-emerald-500 outline-none"
                            title="Ketik langsung untuk ubah stok tersedia"
                          />
                          <button
                            type="button"
                            onClick={() => adjustStock(proj.id, 'available', 'up')}
                            className="w-5 h-5 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 font-bold flex items-center justify-center cursor-pointer text-xs"
                          >+</button>
                        </div>
                      </td>
                      <td className="py-3 px-2 text-center">
                        <div className="inline-flex items-center gap-1 font-mono">
                          <button
                            type="button"
                            onClick={() => adjustStock(proj.id, 'booking', 'down')}
                            className="w-5 h-5 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 font-bold flex items-center justify-center cursor-pointer text-xs"
                          >-</button>
                          <input
                            type="number"
                            min={0}
                            value={proj.unitBooking}
                            onChange={(e) => handleDirectStockChange(proj.id, 'booking', parseInt(e.target.value) || 0)}
                            className="w-12 text-center py-1 px-1 rounded border border-amber-200 dark:border-amber-800 bg-white dark:bg-slate-950 text-amber-700 dark:text-amber-300 font-bold font-mono text-xs focus:ring-1 focus:ring-amber-500 outline-none"
                            title="Ketik langsung untuk ubah stok booking"
                          />
                          <button
                            type="button"
                            onClick={() => adjustStock(proj.id, 'booking', 'up')}
                            className="w-5 h-5 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 font-bold flex items-center justify-center cursor-pointer text-xs"
                          >+</button>
                        </div>
                      </td>
                      <td className="py-3 px-2 text-center">
                        <div className="inline-flex items-center gap-1 font-mono">
                          <button
                            type="button"
                            onClick={() => adjustStock(proj.id, 'sold', 'down')}
                            className="w-5 h-5 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 font-bold flex items-center justify-center cursor-pointer text-xs"
                          >-</button>
                          <input
                            type="number"
                            min={0}
                            value={proj.unitSold}
                            onChange={(e) => handleDirectStockChange(proj.id, 'sold', parseInt(e.target.value) || 0)}
                            className="w-12 text-center py-1 px-1 rounded border border-rose-200 dark:border-rose-800 bg-white dark:bg-slate-950 text-rose-700 dark:text-rose-300 font-bold font-mono text-xs focus:ring-1 focus:ring-rose-500 outline-none"
                            title="Ketik langsung untuk ubah stok terjual"
                          />
                          <button
                            type="button"
                            onClick={() => adjustStock(proj.id, 'sold', 'up')}
                            className="w-5 h-5 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 font-bold flex items-center justify-center cursor-pointer text-xs"
                          >+</button>
                        </div>
                      </td>
                      <td className="py-3 px-2 text-center font-mono font-bold text-slate-900 dark:text-slate-100">
                        {proj.totalUnits}
                      </td>
                      <td className="py-3 px-3 text-center">
                        <div className="flex flex-col items-center gap-1">
                          <span className="font-mono font-bold text-xs">{percentSold}%</span>
                          <div className="w-16 h-1.5 bg-slate-150 dark:bg-slate-800 rounded-full overflow-hidden">
                            <div className="bg-rose-500 h-full" style={{ width: `${percentSold}%` }} />
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleOpenEditModal(proj)}
                            className="px-2.5 py-1.5 bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/60 dark:hover:bg-blue-900/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer transition-all active:scale-95 shadow-2xs"
                            title="Edit Data Proyek & Persediaan Lengkap"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedSiteplanProject(proj);
                              setSelectedSiteplanLot(null);
                            }}
                            className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition-colors cursor-pointer"
                            title="Lihat Siteplan Peta Kaveling"
                          >
                            <Map className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteConfirmation({
                              isOpen: true,
                              projectId: proj.id,
                              projectName: proj.name
                            })}
                            className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg transition-colors cursor-pointer"
                            title="Hapus Proyek"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* STOCK UPDATE ACTIVITY LOGS */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm p-5 text-left">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4 mb-4">
          <div className="flex items-center gap-2">
            <span className="p-2.5 bg-rose-50 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400 rounded-xl">
              <History className="w-5 h-5" />
            </span>
            <div>
              <h3 className="text-sm font-bold text-slate-950 dark:text-slate-100 tracking-tight">
                Log Aktivitas Pemutakhiran Stok Kaveling
              </h3>
              <p className="text-[10px] text-slate-500 font-semibold mt-0.5">
                Mutasi real-time persediaan unit kaveling di seluruh cabang proyek perumahan.
              </p>
            </div>
          </div>
          
          <button
            onClick={() => setStockLogs([])}
            className="px-3 py-1.5 bg-slate-50 hover:bg-red-50 hover:text-red-600 dark:bg-slate-950 border border-slate-250 dark:border-slate-850 rounded-lg text-[10px] font-bold text-slate-500 transition-all cursor-pointer"
          >
            Bersihkan Riwayat Log
          </button>
        </div>

        {stockLogs.length === 0 ? (
          <div className="py-8 text-center text-slate-450 text-xs font-medium space-y-1">
            <p>Belum ada aktivitas mutasi stok kaveling.</p>
            <p className="text-[10px] text-slate-400 font-normal">Aktivitas penambahan atau pengurangan stok kaveling akan tercatat secara instan di sini.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 text-[10px] text-slate-400 uppercase tracking-widest font-black">
                  <th className="py-2.5 px-3">Tanggal & Waktu</th>
                  <th className="py-2.5 px-3">Proyek Properti</th>
                  <th className="py-2.5 px-3">Jenis Mutasi</th>
                  <th className="py-2.5 px-3 text-center">Sebelum</th>
                  <th className="py-2.5 px-3 text-center">Sesudah</th>
                  <th className="py-2.5 px-3">Pengguna / Sales</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs font-medium">
                {stockLogs.map((log) => {
                  const userName = log.updatedBy || log.user || "Anda";
                  const actionLabel = log.changeType || log.action || "Mutasi Stok";
                  return (
                    <tr key={log.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-950/20 transition-colors">
                      <td className="py-2.5 px-3 font-mono text-[10px] text-slate-450 font-bold">{log.timestamp}</td>
                      <td className="py-2.5 px-3 text-slate-800 dark:text-slate-200 font-bold">{log.projectName}</td>
                      <td className="py-2.5 px-3">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-rose-50 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400">
                          {actionLabel}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono text-slate-450 font-bold">{log.prevVal !== undefined ? log.prevVal : log.prevValue}</td>
                      <td className="py-2.5 px-3 text-center font-mono text-blue-600 dark:text-blue-400 font-black">{log.newVal !== undefined ? log.newVal : log.newValue}</td>
                      <td className="py-2.5 px-3 font-semibold text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                        <span className="w-4 h-4 rounded-full bg-slate-250 dark:bg-slate-750 flex items-center justify-center text-[8px] text-slate-700 dark:text-slate-200">
                          {userName.charAt(0).toUpperCase()}
                        </span>
                        <span>{userName}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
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

              {/* Builder Multi-Tipe & Harga Satuan */}
              <div className="p-3 bg-slate-50 dark:bg-slate-950/50 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div>
                    <label className="text-[10px] font-bold uppercase text-slate-700 dark:text-slate-300 block">
                      Daftar Tipe Unit & Harga Jual Satuan
                    </label>
                    <span className="text-[9px] text-slate-400">
                      Tentukan harga berbeda untuk tiap tipe (LB/LT opsional)
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setNewProject(prev => ({
                        ...prev,
                        unitTypes: [
                          ...prev.unitTypes,
                          { id: "ut-new-" + Date.now(), name: "", price: 500000000 }
                        ]
                      }));
                    }}
                    className="px-2 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-md text-[10px] font-bold flex items-center gap-1 cursor-pointer shadow-xs"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Tambah Tipe</span>
                  </button>
                </div>

                <div className="space-y-2 max-h-48 overflow-y-auto pr-0.5">
                  {newProject.unitTypes.map((item, idx) => (
                    <div key={item.id || idx} className="p-2 bg-white dark:bg-slate-900 rounded-lg border border-slate-250 dark:border-slate-800 shadow-2xs space-y-1.5">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-[9px] font-bold font-mono text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60 px-1.5 py-0.5 rounded">
                          Tipe {idx + 1}
                        </span>
                        <input
                          type="text"
                          required
                          placeholder="Nama Tipe (Contoh: Tipe 45 / Amaris)"
                          value={item.name}
                          onChange={(e) => {
                            const val = e.target.value;
                            setNewProject(prev => ({
                              ...prev,
                              unitTypes: prev.unitTypes.map((u, i) => i === idx ? { ...u, name: val } : u)
                            }));
                          }}
                          className="flex-1 px-2 py-1 text-xs font-bold rounded border border-slate-200 dark:border-slate-750 bg-white dark:bg-slate-950 text-slate-850 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500"
                        />
                        {newProject.unitTypes.length > 1 && (
                          <button
                            type="button"
                            onClick={() => {
                              setNewProject(prev => ({
                                ...prev,
                                unitTypes: prev.unitTypes.filter((_, i) => i !== idx)
                              }));
                            }}
                            className="p-1 text-slate-400 hover:text-red-500 transition-colors cursor-pointer"
                            title="Hapus Tipe"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label className="text-[8px] font-bold uppercase text-slate-500 block mb-0.5">
                            Harga Jual (IDR)
                          </label>
                          <input
                            type="number"
                            min={0}
                            required
                            value={item.price}
                            onChange={(e) => {
                              const val = Math.max(0, Number(e.target.value));
                              setNewProject(prev => {
                                const updatedTypes = prev.unitTypes.map((u, i) => i === idx ? { ...u, price: val } : u);
                                const minPrice = updatedTypes.length > 0 ? Math.min(...updatedTypes.map(u => u.price || 0)) : val;
                                return {
                                  ...prev,
                                  unitTypes: updatedTypes,
                                  priceStart: minPrice
                                };
                              });
                            }}
                            className="w-full px-2 py-1 text-xs font-mono font-bold rounded border border-emerald-300 dark:border-emerald-700 bg-emerald-50/40 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="text-[8px] font-bold uppercase text-slate-500 block mb-0.5">
                            Luas Bangunan (LB)
                          </label>
                          <input
                            type="number"
                            min={0}
                            placeholder="m²"
                            value={item.buildingArea || ''}
                            onChange={(e) => {
                              const val = e.target.value ? Number(e.target.value) : undefined;
                              setNewProject(prev => ({
                                ...prev,
                                unitTypes: prev.unitTypes.map((u, i) => i === idx ? { ...u, buildingArea: val } : u)
                              }));
                            }}
                            className="w-full px-2 py-1 text-xs font-mono rounded border border-slate-200 dark:border-slate-750 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="text-[8px] font-bold uppercase text-slate-500 block mb-0.5">
                            Luas Tanah (LT)
                          </label>
                          <input
                            type="number"
                            min={0}
                            placeholder="m²"
                            value={item.surfaceArea || ''}
                            onChange={(e) => {
                              const val = e.target.value ? Number(e.target.value) : undefined;
                              setNewProject(prev => ({
                                ...prev,
                                unitTypes: prev.unitTypes.map((u, i) => i === idx ? { ...u, surfaceArea: val } : u)
                              }));
                            }}
                            className="w-full px-2 py-1 text-xs font-mono rounded border border-slate-200 dark:border-slate-750 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200 focus:outline-none"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-between pt-1 border-t border-slate-200 dark:border-slate-800 text-[10px]">
                  <span className="text-slate-500 font-medium">Harga Mulai (Price Start Otomatis):</span>
                  <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                    Rp {(newProject.unitTypes.length > 0 ? Math.min(...newProject.unitTypes.map(u => u.price || 0)) : newProject.priceStart).toLocaleString("id-ID")}
                  </span>
                </div>
              </div>

              {/* Rincian Alokasi Stok Kaveling Awal */}
              <div className="p-3 bg-slate-50 dark:bg-slate-950/50 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase text-slate-700 dark:text-slate-300">
                    Alokasi Persediaan Stok Kaveling
                  </span>
                  <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300">
                    Total: {Number(newProject.unitAvailable || 0) + Number(newProject.unitBooking || 0) + Number(newProject.unitSold || 0)} Unit
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div className="p-2 bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/60 dark:border-emerald-800/50 rounded-lg">
                    <label className="text-[8.5px] font-bold uppercase text-emerald-800 dark:text-emerald-300 block mb-1">
                      Ready / Tersedia
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={newProject.unitAvailable}
                      onChange={(e) => {
                        const val = Math.max(0, Number(e.target.value));
                        setNewProject(prev => ({
                          ...prev,
                          unitAvailable: val,
                          totalUnits: val + Number(prev.unitBooking || 0) + Number(prev.unitSold || 0)
                        }));
                      }}
                      className="w-full px-2 py-1.5 rounded bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-700 text-xs font-mono font-bold text-emerald-700 dark:text-emerald-300 focus:outline-none"
                    />
                  </div>

                  <div className="p-2 bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/60 dark:border-amber-800/50 rounded-lg">
                    <label className="text-[8.5px] font-bold uppercase text-amber-800 dark:text-amber-300 block mb-1">
                      Hold / Booking
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={newProject.unitBooking}
                      onChange={(e) => {
                        const val = Math.max(0, Number(e.target.value));
                        setNewProject(prev => ({
                          ...prev,
                          unitBooking: val,
                          totalUnits: Number(prev.unitAvailable || 0) + val + Number(prev.unitSold || 0)
                        }));
                      }}
                      className="w-full px-2 py-1.5 rounded bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 text-xs font-mono font-bold text-amber-700 dark:text-amber-300 focus:outline-none"
                    />
                  </div>

                  <div className="p-2 bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200/60 dark:border-rose-800/50 rounded-lg">
                    <label className="text-[8.5px] font-bold uppercase text-rose-800 dark:text-rose-300 block mb-1">
                      Sold / Terjual
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={newProject.unitSold}
                      onChange={(e) => {
                        const val = Math.max(0, Number(e.target.value));
                        setNewProject(prev => ({
                          ...prev,
                          unitSold: val,
                          totalUnits: Number(prev.unitAvailable || 0) + Number(prev.unitBooking || 0) + val
                        }));
                      }}
                      className="w-full px-2 py-1.5 rounded bg-white dark:bg-slate-900 border border-rose-300 dark:border-rose-700 text-xs font-mono font-bold text-rose-700 dark:text-rose-300 focus:outline-none"
                    />
                  </div>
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

      {/* MODAL: EDIT DATA PROJECT & STOK PROPERTI */}
      {projectToEdit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-fade-in">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-lg border border-slate-200 dark:border-slate-800 overflow-hidden max-h-[92vh] flex flex-col">
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between border-b border-slate-800 shrink-0">
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-lg bg-blue-500/20 text-blue-400">
                  <Edit3 className="w-4 h-4 text-blue-400" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">Edit Project & Persediaan Stok</h3>
                  <p className="text-[10px] text-slate-400">Perbarui nama, lokasi, tipe unit, harga, dan alokasi stok kaveling</p>
                </div>
              </div>
              <button 
                onClick={() => setProjectToEdit(null)} 
                className="hover:bg-slate-800 p-1.5 rounded-lg text-slate-400 hover:text-white transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <form onSubmit={handleUpdateProjectSubmit} className="p-5 space-y-4 overflow-y-auto flex-1 text-left">
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 block mb-1">
                  Nama Project Properti
                </label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Arcadia Townhouse Cimahi"
                  value={projectToEdit.name}
                  onChange={(e) => setProjectToEdit(prev => prev ? ({ ...prev, name: e.target.value }) : null)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 block mb-1">
                  Lokasi / Alamat Proyek
                </label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Jl. Somawinata, Cipageran, Bandung Barat"
                  value={projectToEdit.location}
                  onChange={(e) => setProjectToEdit(prev => prev ? ({ ...prev, location: e.target.value }) : null)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>

              {/* Builder Multi-Tipe & Harga Satuan untuk Edit */}
              <div className="p-3.5 bg-slate-50 dark:bg-slate-950/50 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div>
                    <label className="text-[10.5px] font-black uppercase text-slate-800 dark:text-slate-200 tracking-wider block">
                      Daftar Tipe Unit & Harga Satuan
                    </label>
                    <span className="text-[9.5px] text-slate-400">
                      Ubah atau tambah tipe rumah dan tentukan harga jual masing-masing
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setProjectToEdit(prev => prev ? ({
                        ...prev,
                        unitTypes: [
                          ...prev.unitTypes,
                          { id: "ut-edit-" + Date.now(), name: "", price: 500000000 }
                        ]
                      }) : null);
                    }}
                    className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-[10px] font-bold flex items-center gap-1 cursor-pointer shadow-xs transition-colors"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Tambah Tipe</span>
                  </button>
                </div>

                <div className="space-y-2 max-h-56 overflow-y-auto pr-0.5">
                  {projectToEdit.unitTypes.map((item, idx) => (
                    <div key={item.id || idx} className="p-2.5 bg-white dark:bg-slate-900 rounded-lg border border-slate-250 dark:border-slate-800 shadow-2xs space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[9px] font-bold font-mono text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60 px-1.5 py-0.5 rounded">
                          Tipe {idx + 1}
                        </span>
                        <input
                          type="text"
                          required
                          placeholder="Nama Tipe (Contoh: Tipe 45 / Amaris)"
                          value={item.name}
                          onChange={(e) => {
                            const val = e.target.value;
                            setProjectToEdit(prev => prev ? ({
                              ...prev,
                              unitTypes: prev.unitTypes.map((u, i) => i === idx ? { ...u, name: val } : u)
                            }) : null);
                          }}
                          className="flex-1 px-2.5 py-1 text-xs font-bold rounded border border-slate-200 dark:border-slate-750 bg-white dark:bg-slate-950 text-slate-850 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500"
                        />
                        {projectToEdit.unitTypes.length > 1 && (
                          <button
                            type="button"
                            onClick={() => {
                              setProjectToEdit(prev => prev ? ({
                                ...prev,
                                unitTypes: prev.unitTypes.filter((_, i) => i !== idx)
                              }) : null);
                            }}
                            className="p-1 text-slate-400 hover:text-red-500 transition-colors cursor-pointer"
                            title="Hapus Tipe"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label className="text-[8.5px] font-bold uppercase text-slate-500 block mb-0.5">
                            Harga Jual (IDR)
                          </label>
                          <input
                            type="number"
                            min={0}
                            required
                            value={item.price}
                            onChange={(e) => {
                              const val = Math.max(0, Number(e.target.value));
                              setProjectToEdit(prev => {
                                if (!prev) return null;
                                const updatedTypes = prev.unitTypes.map((u, i) => i === idx ? { ...u, price: val } : u);
                                const minPrice = updatedTypes.length > 0 ? Math.min(...updatedTypes.map(u => u.price || 0)) : val;
                                return {
                                  ...prev,
                                  unitTypes: updatedTypes,
                                  priceStart: minPrice
                                };
                              });
                            }}
                            className="w-full px-2 py-1 text-xs font-mono font-bold rounded border border-emerald-300 dark:border-emerald-700 bg-emerald-50/40 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="text-[8.5px] font-bold uppercase text-slate-500 block mb-0.5">
                            Luas Bangunan (LB)
                          </label>
                          <input
                            type="number"
                            min={0}
                            placeholder="m²"
                            value={item.buildingArea || ''}
                            onChange={(e) => {
                              const val = e.target.value ? Number(e.target.value) : undefined;
                              setProjectToEdit(prev => prev ? ({
                                ...prev,
                                unitTypes: prev.unitTypes.map((u, i) => i === idx ? { ...u, buildingArea: val } : u)
                              }) : null);
                            }}
                            className="w-full px-2 py-1 text-xs font-mono rounded border border-slate-200 dark:border-slate-750 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="text-[8.5px] font-bold uppercase text-slate-500 block mb-0.5">
                            Luas Tanah (LT)
                          </label>
                          <input
                            type="number"
                            min={0}
                            placeholder="m²"
                            value={item.surfaceArea || ''}
                            onChange={(e) => {
                              const val = e.target.value ? Number(e.target.value) : undefined;
                              setProjectToEdit(prev => prev ? ({
                                ...prev,
                                unitTypes: prev.unitTypes.map((u, i) => i === idx ? { ...u, surfaceArea: val } : u)
                              }) : null);
                            }}
                            className="w-full px-2 py-1 text-xs font-mono rounded border border-slate-200 dark:border-slate-750 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200 focus:outline-none"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-between pt-1 border-t border-slate-200 dark:border-slate-800 text-[10px]">
                  <span className="text-slate-500 font-medium">Harga Mulai Terendah (Price Start):</span>
                  <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                    Rp {(projectToEdit.unitTypes.length > 0 ? Math.min(...projectToEdit.unitTypes.map(u => u.price || 0)) : projectToEdit.priceStart).toLocaleString("id-ID")}
                  </span>
                </div>
              </div>

              {/* Rincian Stok Kaveling */}
              <div className="p-3.5 bg-slate-50 dark:bg-slate-950/50 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10.5px] font-black uppercase text-slate-800 dark:text-slate-200 tracking-wider">
                    Persediaan Stok Kaveling
                  </span>
                  <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300">
                    Total: {(Number(projectToEdit.unitAvailable) || 0) + (Number(projectToEdit.unitBooking) || 0) + (Number(projectToEdit.unitSold) || 0)} Unit
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div className="p-2 bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/60 dark:border-emerald-800/50 rounded-lg">
                    <label className="text-[8.5px] font-bold uppercase text-emerald-800 dark:text-emerald-300 block mb-1">
                      Ready / Tersedia
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={projectToEdit.unitAvailable}
                      onChange={(e) => setProjectToEdit(prev => prev ? ({ ...prev, unitAvailable: Math.max(0, Number(e.target.value)) }) : null)}
                      className="w-full px-2 py-1.5 rounded bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-700 text-xs font-mono font-bold text-emerald-700 dark:text-emerald-300 focus:outline-none"
                    />
                  </div>

                  <div className="p-2 bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/60 dark:border-amber-800/50 rounded-lg">
                    <label className="text-[8.5px] font-bold uppercase text-amber-800 dark:text-amber-300 block mb-1">
                      Hold / Booking (UTJ)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={projectToEdit.unitBooking}
                      onChange={(e) => setProjectToEdit(prev => prev ? ({ ...prev, unitBooking: Math.max(0, Number(e.target.value)) }) : null)}
                      className="w-full px-2 py-1.5 rounded bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 text-xs font-mono font-bold text-amber-700 dark:text-amber-300 focus:outline-none"
                    />
                  </div>

                  <div className="p-2 bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200/60 dark:border-rose-800/50 rounded-lg">
                    <label className="text-[8.5px] font-bold uppercase text-rose-800 dark:text-rose-300 block mb-1">
                      Sold / Akad Lunas
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={projectToEdit.unitSold}
                      onChange={(e) => setProjectToEdit(prev => prev ? ({ ...prev, unitSold: Math.max(0, Number(e.target.value)) }) : null)}
                      className="w-full px-2 py-1.5 rounded bg-white dark:bg-slate-900 border border-rose-300 dark:border-rose-700 text-xs font-mono font-bold text-rose-700 dark:text-rose-300 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 block mb-1">
                  Deskripsi / Slogan Proyek
                </label>
                <textarea
                  rows={2}
                  placeholder="Tuliskan keunggulan utama residensial..."
                  value={projectToEdit.description}
                  onChange={(e) => setProjectToEdit(prev => prev ? ({ ...prev, description: e.target.value }) : null)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                ></textarea>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setProjectToEdit(null)}
                  className="px-4 py-2 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400 font-bold rounded-lg cursor-pointer transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-blue-700 hover:bg-blue-800 text-white font-bold rounded-lg shadow-sm cursor-pointer transition-all active:scale-95"
                >
                  Simpan Perubahan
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
                    const idToDelete = deleteConfirmation.projectId;
                    const nameToDelete = deleteConfirmation.projectName || "Proyek";
                    setManagedProjects((prev) => prev.filter((p) => p.id !== idToDelete));
                    deleteProject(idToDelete);
                    setSuccessToast(`Project "${nameToDelete}" berhasil dihapus dari sistem.`);
                    setTimeout(() => setSuccessToast(null), 4000);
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
                            window.open(waUrl, "_blank", "noopener,noreferrer");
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

      {/* INTERACTIVE MORTGAGE (KPR) SIMULATOR MODAL */}
      {selectedKprProject && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-fade-in">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl animate-in zoom-in-95 duration-200 text-left font-sans">
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between border-b border-slate-800">
              <h3 className="text-sm font-bold flex items-center gap-2">
                <DollarSign className="w-5 h-5 text-emerald-400" /> 
                Simulasi KPR & Angsuran Bulanan
              </h3>
              <button 
                onClick={() => setSelectedKprProject(null)} 
                className="hover:bg-slate-800 p-1.5 rounded-lg text-slate-400 hover:text-white transition-colors"
              >
                ✕
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="p-3.5 bg-slate-50 dark:bg-slate-950/40 rounded-xl border border-slate-150 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[9px] text-slate-400 font-bold uppercase tracking-wider block">Proyek Acuan</span>
                  {selectedKprUnitType && (
                    <span className="text-[9.5px] font-bold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60 px-2 py-0.5 rounded font-mono">
                      {selectedKprUnitType.name}
                    </span>
                  )}
                </div>
                <h4 className="text-sm font-bold text-slate-800 dark:text-slate-200">{selectedKprProject.name}</h4>
                <p className="text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400">
                  Harga Unit Terpilih: Rp {activeKprPrice.toLocaleString("id-ID")}
                </p>

                {/* Dropdown pilih tipe unit jika ada lebih dari 1 tipe */}
                {((selectedKprProject.unitTypes && selectedKprProject.unitTypes.length > 0) || (selectedKprProject.typeUnits && selectedKprProject.typeUnits.length > 1)) && (
                  <div className="pt-2 border-t border-slate-200/60 dark:border-slate-800/60">
                    <label className="text-[9px] font-bold uppercase text-slate-500 dark:text-slate-400 block mb-1">
                      Pilih Tipe Unit untuk Dihitung:
                    </label>
                    <select
                      value={selectedKprUnitType?.id || selectedKprUnitType?.name || ""}
                      onChange={(e) => {
                        const allTypes = (selectedKprProject.unitTypes && selectedKprProject.unitTypes.length > 0)
                          ? selectedKprProject.unitTypes
                          : selectedKprProject.typeUnits.map((t, idx) => ({ id: `t-${idx}`, name: t, price: selectedKprProject.priceStart }));
                        const found = allTypes.find(u => u.id === e.target.value || u.name === e.target.value);
                        if (found) setSelectedKprUnitType(found);
                      }}
                      className="w-full px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    >
                      {((selectedKprProject.unitTypes && selectedKprProject.unitTypes.length > 0)
                        ? selectedKprProject.unitTypes
                        : selectedKprProject.typeUnits.map((t, idx) => ({ id: `t-${idx}`, name: t, price: selectedKprProject.priceStart }))
                      ).map((u, i) => (
                        <option key={u.id || i} value={u.id || u.name}>
                          {u.name} — Rp {u.price.toLocaleString("id-ID")} {u.buildingArea ? `(LB ${u.buildingArea} / LT ${u.surfaceArea || '-'})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* DP Percent Input */}
                <div className="space-y-1">
                  <label className="text-[10px] font-extrabold uppercase text-slate-500 block">
                    Uang Muka / DP (%): <span className="font-mono text-xs text-blue-600">{kprDpPercent}%</span>
                  </label>
                  <input
                    type="range"
                    min="5"
                    max="50"
                    step="5"
                    value={kprDpPercent}
                    onChange={(e) => setKprDpPercent(parseInt(e.target.value))}
                    className="w-full accent-blue-600 cursor-pointer h-1.5 bg-slate-150 rounded-lg"
                  />
                  <div className="text-[10px] text-slate-450 font-bold">
                    Nominal DP: <span className="font-mono text-slate-700 dark:text-slate-300 font-bold">Rp {((activeKprPrice * kprDpPercent) / 100).toLocaleString("id-ID")}</span>
                  </div>
                </div>

                {/* Suku Bunga Input */}
                <div className="space-y-1">
                  <label className="text-[10px] font-extrabold uppercase text-slate-500 block">
                    Suku Bunga Efektif (%): <span className="font-mono text-xs text-blue-600">{kprInterestRate}%</span>
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="20"
                    step="0.1"
                    value={kprInterestRate}
                    onChange={(e) => setKprInterestRate(parseFloat(e.target.value) || 0)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-bold font-mono focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                  <span className="text-[9px] text-slate-400 font-semibold block">Suku bunga tahunan fixed per tahun</span>
                </div>

                {/* Tenor Years Input */}
                <div className="space-y-1 sm:col-span-2">
                  <label className="text-[10px] font-extrabold uppercase text-slate-500 block">
                    Jangka Waktu / Tenor KPR: <span className="font-mono text-xs text-blue-600">{kprTenorYears} Tahun</span>
                  </label>
                  <input
                    type="range"
                    min="5"
                    max="30"
                    step="5"
                    value={kprTenorYears}
                    onChange={(e) => setKprTenorYears(parseInt(e.target.value))}
                    className="w-full accent-blue-600 cursor-pointer h-1.5 bg-slate-150 rounded-lg"
                  />
                  <div className="flex justify-between text-[9px] text-slate-400 font-bold">
                    <span>5 Thn</span>
                    <span>10 Thn</span>
                    <span>15 Thn</span>
                    <span>20 Thn</span>
                    <span>25 Thn</span>
                    <span>30 Thn</span>
                  </div>
                </div>
              </div>

              {/* SIMULATION RESULTS */}
              <div className="p-4 bg-emerald-500/10 border border-emerald-500/20 rounded-2xl space-y-3.5">
                <div className="flex items-center gap-1.5 border-b border-emerald-500/10 pb-2">
                  <Calculator className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider">Hasil Perhitungan Estimasi</span>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <span className="text-[9px] text-slate-400 uppercase font-black block tracking-wider">Pokok Pinjaman KPR</span>
                    <span className="text-sm font-bold text-slate-800 dark:text-slate-100 font-mono">
                      Rp {(selectedKprProject.priceStart - (selectedKprProject.priceStart * kprDpPercent) / 100).toLocaleString("id-ID")}
                    </span>
                  </div>
                  <div>
                    <span className="text-[9px] text-slate-400 uppercase font-black block tracking-wider">Uang Muka (DP)</span>
                    <span className="text-sm font-bold text-slate-850 dark:text-slate-200 font-mono">
                      Rp {((selectedKprProject.priceStart * kprDpPercent) / 100).toLocaleString("id-ID")}
                    </span>
                  </div>
                </div>

                <div className="pt-2 border-t border-emerald-500/10 flex justify-between items-center">
                  <div className="text-left">
                    <span className="text-[9.5px] text-emerald-700 dark:text-emerald-400 uppercase font-black block tracking-wider">Estimasi Angsuran / Bulan</span>
                    <span className="text-[10px] text-slate-450 font-medium">Sistem bunga anuitas efektif</span>
                  </div>
                  <div className="text-right">
                    <span className="text-lg font-black text-emerald-600 dark:text-emerald-400 font-mono">
                      Rp {Math.round(kprMonthlyInstallment).toLocaleString("id-ID")}
                    </span>
                    <span className="text-[8px] text-slate-400 font-black uppercase tracking-widest block">/ Bulan flat</span>
                  </div>
                </div>
              </div>

              <div className="text-[9.5px] text-slate-450 leading-relaxed italic bg-slate-50 dark:bg-slate-950/40 p-2.5 rounded-lg border border-slate-150 dark:border-slate-800">
                *Catatan: Hasil perhitungan di atas hanyalah estimasi simulasi awal kpr. Suku bunga riil di lapangan dapat berubah sewaktu-waktu mengikuti kebijakan masing-masing Bank penyedia KPR.
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-950/40 border-t border-slate-150 dark:border-slate-800 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSelectedKprProject(null)}
                className="px-4 py-2 bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-750 dark:text-slate-350 text-xs font-bold rounded-lg cursor-pointer"
              >
                Tutup Simulasi
              </button>
              <button
                type="button"
                onClick={() => {
                  alert(`Hasil Simulasi KPR: Estimasi angsuran Rp ${Math.round(kprMonthlyInstallment).toLocaleString("id-ID")}/bulan selama ${kprTenorYears} tahun berhasil disimpan.`);
                  setSelectedKprProject(null);
                }}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg cursor-pointer flex items-center gap-1.5 shadow-sm shadow-emerald-500/10"
              >
                Simpan Hasil Simulasi
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
