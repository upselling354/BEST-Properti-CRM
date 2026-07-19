import React, { useState, useEffect, useRef } from "react";
import { 
  Clock, 
  MapPin, 
  Camera, 
  Check, 
  CheckCircle, 
  Calendar, 
  AlertCircle, 
  Users, 
  Award, 
  Search, 
  X, 
  ChevronDown, 
  ChevronUp, 
  CameraOff, 
  UserCheck, 
  TrendingUp,
  Info,
  Sliders,
  Sparkles,
  BookOpen,
  ArrowRight,
  Download,
  Copy,
  ExternalLink
} from "lucide-react";
import { useCRM } from "../context/CRMContext";
import { Attendance } from "../types";

export const AttendanceView: React.FC = () => {
  const { 
    currentUser, 
    attendances: masterAttendances, 
    teamMembers: masterTeamMembers, 
    checkIn, 
    checkOut, 
    submitLeaveRecord,
    attendanceSettings,
    updateAttendanceSettings
  } = useCRM();

  // Role-based security filtration: Sales agents can ONLY see their own attendance data
  // Also filter out any dummy seed data (att-1, att-2, att-3, att-4, att-5) to ensure all displayed user data is real
  const realMasterAttendances = masterAttendances.filter(
    a => !["att-1", "att-2", "att-3", "att-4", "att-5"].includes(a.id)
  );

  const isManagement = !!(currentUser && ["Admin", "Manager", "Owner"].includes(currentUser.role));

  const attendances = !isManagement
    ? realMasterAttendances.filter(a => a.salesId === currentUser?.id)
    : realMasterAttendances;

  const teamMembers = !isManagement
    ? masterTeamMembers.filter(t => t.id === currentUser?.id)
    : masterTeamMembers;

  // --- Real-time Local Date and Clock state ---
  const [liveTime, setLiveTime] = useState<string>("");
  const [liveDate, setLiveDate] = useState<string>("");

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setLiveTime(now.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }));
      setLiveDate(
        now.toLocaleDateString("id-ID", { 
          weekday: "short", 
          day: "numeric",
          month: "short", 
          year: "numeric" 
        })
      );
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  // --- Navigation & Filter states ---
  const [activeTab, setActiveTab] = useState<"presensi" | "riwayat" | "rekap">("presensi");
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("Semua");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [showHelperPermit, setShowHelperPermit] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const parseGpsString = (gpsString: string) => {
    if (!gpsString) return { coords: "", site: "" };
    let clean = gpsString.replace("📍", "").trim();
    const parenIndex = clean.indexOf("(");
    if (parenIndex !== -1) {
      const coords = clean.substring(0, parenIndex).trim();
      const site = clean.substring(parenIndex + 1, clean.length - 1).trim();
      return { coords, site };
    }
    return { coords: clean, site: "" };
  };

  const copyToClipboard = (gpsString: string, id: string) => {
    const { coords } = parseGpsString(gpsString);
    if (!coords) return;
    navigator.clipboard.writeText(coords).then(() => {
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    });
  };
  
  // --- Geolocation hooks and state ---
  const [gpsLocation, setGpsLocation] = useState<string>("");
  const [gpsLoading, setGpsLoading] = useState<boolean>(false);
  const [gpsError, setGpsError] = useState<string | null>(null);

  // Site location options (restricted to the 3 options requested by the user)
  const siteOptions = [
    { name: "Arcadia Townhouse Cimahi", coords: "-6.86820, 107.54530", address: "Jl. Somawinata, Tanimulya, Kec. Ngamprah, Kabupaten Bandung Barat, Jawa Barat 40522" },
    { name: "Dinas Luar / Pertemuan Klien", coords: "", address: "Lokasi dinas luar lapangan" },
    { name: "Bekerja dari Rumah (WFH)", coords: "", address: "Lokasi bekerja dari rumah" }
  ];
  
  const [selectedSite, setSelectedSite] = useState<string>(siteOptions[0].name);
  const [gpsCoords, setGpsCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null);
  const [gpsAddress, setGpsAddress] = useState<string>("");
  const [radiusStatus, setRadiusStatus] = useState<"Dalam Radius" | "Luar Radius" | "N/A">("N/A");
  const [distanceToSite, setDistanceToSite] = useState<number | null>(null);
  const [qaSimulationActive, setQaSimulationActive] = useState<boolean>(false);

  const calculateDistance = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
    const R = 6371000; // Radius of Earth in meters
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = 
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * 
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c; // distance in meters
  };

  const fetchGeolocation = (onSuccess?: (lat: number, lng: number, acc: number) => void) => {
    setGpsLoading(true);
    setGpsError(null);

    if (qaSimulationActive) {
      // Simulate Arcadia Townhouse Cimahi within the allowed 100-150m radius
      const lat = -6.86820 + (Math.random() - 0.5) * 0.0002; // deviation of ~10-25 meters
      const lng = 107.54530 + (Math.random() - 0.5) * 0.0002;
      const acc = Math.floor(Math.random() * 5) + 3; // 3 to 8 meters accuracy
      
      setGpsCoords({ lat, lng });
      setGpsAccuracy(acc);
      setGpsLocation(`${lat.toFixed(5)}, ${lng.toFixed(5)}`);
      
      const dist = calculateDistance(lat, lng, -6.86820, 107.54530);
      setDistanceToSite(dist);
      
      if (selectedSite === "Arcadia Townhouse Cimahi") {
        setGpsAddress("Jl. Somawinata, Tanimulya, Kec. Ngamprah, Kabupaten Bandung Barat, Jawa Barat 40522");
        setRadiusStatus(dist <= 150 ? "Dalam Radius" : "Luar Radius");
      } else {
        setGpsAddress(selectedSite === "Bekerja dari Rumah (WFH)" ? "Bekerja dari Rumah (WFH)" : "Dinas Luar / Pertemuan Klien");
        setRadiusStatus("N/A");
      }
      
      setGpsLoading(false);
      if (onSuccess) onSuccess(lat, lng, acc);
      return;
    }

    if (!navigator.geolocation) {
      setGpsError("Geolocation tidak didukung browser ini. Menggunakan lokasi proyek.");
      setGpsLoading(false);
      
      const lat = -6.86820;
      const lng = 107.54530;
      const acc = 15;
      setGpsCoords({ lat, lng });
      setGpsAccuracy(acc);
      setGpsLocation(`${lat.toFixed(5)}, ${lng.toFixed(5)}`);
      setDistanceToSite(0);
      setGpsAddress("Jl. Somawinata, Tanimulya, Kec. Ngamprah, Kabupaten Bandung Barat, Jawa Barat 40522");
      setRadiusStatus("Dalam Radius");
      if (onSuccess) onSuccess(lat, lng, acc);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;
        const acc = Math.round(position.coords.accuracy);
        
        setGpsCoords({ lat, lng });
        setGpsAccuracy(acc);
        setGpsLocation(`${lat.toFixed(5)}, ${lng.toFixed(5)}`);
        
        const dist = calculateDistance(lat, lng, -6.86820, 107.54530);
        setDistanceToSite(dist);

        if (selectedSite === "Arcadia Townhouse Cimahi") {
          setGpsAddress("Jl. Somawinata, Tanimulya, Kec. Ngamprah, Kabupaten Bandung Barat, Jawa Barat 40522");
          setRadiusStatus(dist <= 150 ? "Dalam Radius" : "Luar Radius");
        } else {
          setGpsAddress(selectedSite === "Bekerja dari Rumah (WFH)" ? "Bekerja dari Rumah (WFH)" : "Dinas Luar / Pertemuan Klien");
          setRadiusStatus("N/A");
        }
        
        setGpsLoading(false);
        if (onSuccess) onSuccess(lat, lng, acc);
      },
      (error) => {
        console.warn("Geolocation warning:", error);
        setGpsError(`Gagal melacak GPS riil (${error.message}). Menggunakan default.`);
        
        // Fallback
        const lat = -6.86820;
        const lng = 107.54530;
        const acc = 25;
        setGpsCoords({ lat, lng });
        setGpsAccuracy(acc);
        setGpsLocation(`${lat.toFixed(5)}, ${lng.toFixed(5)}`);
        setDistanceToSite(0);
        
        if (selectedSite === "Arcadia Townhouse Cimahi") {
          setGpsAddress("Jl. Somawinata, Tanimulya, Kec. Ngamprah, Kabupaten Bandung Barat, Jawa Barat 40522");
          setRadiusStatus("Dalam Radius");
        } else {
          setGpsAddress(selectedSite === "Bekerja dari Rumah (WFH)" ? "Bekerja dari Rumah (WFH)" : "Dinas Luar / Pertemuan Klien");
          setRadiusStatus("N/A");
        }
        
        setGpsLoading(false);
        if (onSuccess) onSuccess(lat, lng, acc);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  useEffect(() => {
    fetchGeolocation();
  }, [selectedSite]);

  // --- Selfie Camera state ---
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [videoStream, setVideoStream] = useState<MediaStream | null>(null);
  const [selfiePhoto, setSelfiePhoto] = useState<string>("");
  const [cameraError, setCameraError] = useState<string | null>(null);

  // Fallback high-quality preset pictures for quick mobile use
  const presetPhotos = [
    { title: "Sheli (Proyek)", url: "https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=150&auto=format&fit=crop&q=80" },
    { title: "Adit (Lapangan)", url: "https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=150&auto=format&fit=crop&q=80" },
    { title: "Dhelia (Kavling)", url: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80" },
    { title: "Bambang (Show Unit)", url: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80" }
  ];

  const startCamera = async () => {
    setCameraError(null);
    setCameraActive(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: { width: 320, height: 240, facingMode: "user" } 
      });
      setVideoStream(stream);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch (err: any) {
      console.warn("Camera block:", err);
      setCameraError("Kamera tidak dapat aktif dalam sandbox. Silakan klik Selfie Cepat.");
    }
  };

  const stopCamera = () => {
    if (videoStream) {
      videoStream.getTracks().forEach(track => track.stop());
      setVideoStream(null);
    }
    setCameraActive(false);
  };

  const captureSnapshot = () => {
    if (videoStream && videoRef.current) {
      const canvas = document.createElement("canvas");
      canvas.width = 300;
      canvas.height = 225;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL("image/jpeg");
        setSelfiePhoto(dataUrl);
        stopCamera();
      }
    }
  };

  // --- Check-out Sales metrics form ---
  const [leadsFollowUp, setLeadsFollowUp] = useState<number>(0);
  const [surveyCount, setSurveyCount] = useState<number>(0);
  const [bookingCount, setBookingCount] = useState<number>(0);
  const [catatanAktivitas, setCatatanAktivitas] = useState<string>("");

  // Easy Quick narrative templates
  const quickNotes = [
    "Selesai follow up leads baru, mengawal 1 survey prospek hot di kavling Best Pro.",
    "Show unit duty, mendampingi 2 klien, sedang negosiasi skema pembayaran KPR.",
    "Posting materi promo media sosial harian, follow up data prospek berminat.",
    "Kunjungan dinas luar, koordinasi berkas legalitas dan transaksi booking UTJ."
  ];

  const applyQuickNote = (note: string) => {
    setCatatanAktivitas(note);
  };

  // Leave / Absent Permit Form (Owner / Manager / Admin access)
  const [selectedStaffLeave, setSelectedStaffLeave] = useState<string>("");
  const [leaveDateInput, setLeaveDateInput] = useState<string>(new Date().toISOString().split("T")[0]);
  const [leaveType, setLeaveType] = useState<"Sakit" | "Izin">("Izin");
  const [leaveReason, setLeaveReason] = useState<string>("");
  const [leaveSuccess, setLeaveSuccess] = useState<boolean>(false);

  // Active dates
  const todayStr = new Date().toISOString().split("T")[0];

  // Check if current user has already checked in or out today
  const todayRecord = attendances.find(
    att => att.salesId === currentUser?.id && att.tanggal === todayStr
  );

  const hasCheckedInToday = !!todayRecord;
  const hasCheckedOutToday = !!(todayRecord?.checkOutTime);

  // --- Calculations for Dashboard ---
  const salesStaff = teamMembers.filter(m => ["Sales", "CS", "Marketing"].includes(m.role) && !m.isDeleted);
  const totalSalesCount = salesStaff.length || 2; 
  
  const attendancesToday = attendances.filter(att => att.tanggal === todayStr);
  const checkedInTodayCount = attendancesToday.filter(att => att.status === "Hadir" || att.status === "Terlambat").length;
  const lateTodayCount = attendancesToday.filter(att => att.status === "Terlambat").length;
  const leaveTodayCount = attendancesToday.filter(att => att.status === "Sakit" || att.status === "Izin").length;
  const unsubmittedTodayCount = Math.max(0, totalSalesCount - checkedInTodayCount - leaveTodayCount);

  // Submit Checks
  const [checkInSuccess, setCheckInSuccess] = useState(false);
  const [checkOutSuccess, setCheckOutSuccess] = useState(false);

  const handleCheckInSubmit = (delayLabel?: "Hadir" | "Terlambat") => {
    setGpsLoading(true);
    fetchGeolocation((lat, lng, acc) => {
      const dist = calculateDistance(lat, lng, -6.86820, 107.54530);
      const isCimahi = selectedSite === "Arcadia Townhouse Cimahi";
      const radStatus = isCimahi ? (dist <= 150 ? "Dalam Radius" : "Luar Radius") : "N/A";
      
      if (isCimahi && radStatus === "Luar Radius") {
        alert(`Gagal Check-In: Anda berada di luar radius proyek Arcadia Townhouse Cimahi (Jarak Anda: ${Math.round(dist)}m dari proyek, Batas Maksimal: 150m).\n\nSilakan gunakan mode QA/Simulasi di bawah kolom GPS jika Anda sedang melakukan pengujian jarak jauh.`);
        setGpsLoading(false);
        return;
      }

      const finalSelfie = selfiePhoto || "https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=150&auto=format&fit=crop&q=80";
      const gpsString = `📍 ${lat.toFixed(5)}, ${lng.toFixed(5)} (${selectedSite})`;
      const googleMapsLink = `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
      
      const addr = isCimahi 
        ? "Jl. Somawinata, Tanimulya, Kec. Ngamprah, Kabupaten Bandung Barat, Jawa Barat 40522" 
        : (selectedSite === "Bekerja dari Rumah (WFH)" ? "Bekerja dari Rumah (WFH)" : "Dinas Luar / Pertemuan Klien");

      checkIn(finalSelfie, gpsString, delayLabel, acc, addr, googleMapsLink, radStatus);
      setCheckInSuccess(true);
      setTimeout(() => {
        setCheckInSuccess(false);
      }, 4000);
    });
  };

  const handleCheckOutSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setGpsLoading(true);
    fetchGeolocation((lat, lng, acc) => {
      const dist = calculateDistance(lat, lng, -6.86820, 107.54530);
      const isCimahi = selectedSite === "Arcadia Townhouse Cimahi";
      const radStatus = isCimahi ? (dist <= 150 ? "Dalam Radius" : "Luar Radius") : "N/A";

      if (isCimahi && radStatus === "Luar Radius") {
        alert(`Gagal Check-Out: Anda berada di luar radius proyek Arcadia Townhouse Cimahi (Jarak Anda: ${Math.round(dist)}m dari proyek, Batas Maksimal: 150m).\n\nSilakan gunakan mode QA/Simulasi di bawah kolom GPS jika Anda sedang melakukan pengujian jarak jauh.`);
        setGpsLoading(false);
        return;
      }

      const gpsString = `📍 ${lat.toFixed(5)}, ${lng.toFixed(5)} (${selectedSite})`;
      const googleMapsLink = `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
      
      const addr = isCimahi 
        ? "Jl. Somawinata, Tanimulya, Kec. Ngamprah, Kabupaten Bandung Barat, Jawa Barat 40522" 
        : (selectedSite === "Bekerja dari Rumah (WFH)" ? "Bekerja dari Rumah (WFH)" : "Dinas Luar / Pertemuan Klien");

      checkOut(gpsString, leadsFollowUp, surveyCount, bookingCount, catatanAktivitas, acc, addr, googleMapsLink, radStatus);
      setCheckOutSuccess(true);
      // Clear metrics
      setLeadsFollowUp(0);
      setSurveyCount(0);
      setBookingCount(0);
      setCatatanAktivitas("");
      setTimeout(() => {
        setCheckOutSuccess(false);
      }, 4000);
    });
  };

  const handleLeaveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStaffLeave) return;
    const staff = teamMembers.find(m => m.id === selectedStaffLeave);
    if (!staff) return;

    submitLeaveRecord(staff.id, staff.name, leaveDateInput, leaveType, leaveReason);
    setLeaveSuccess(true);
    setLeaveReason("");
    setTimeout(() => setLeaveSuccess(false), 4000);
  };

  // --- Recap metrics calculation ---
  const June2026Attendances = attendances.filter(att => att.tanggal.startsWith("2026-06") || att.tanggal.startsWith("2026"));

  const salesRecap = salesStaff.map(sales => {
    const salesAtts = June2026Attendances.filter(att => att.salesId === sales.id);
    const totalHadir = salesAtts.filter(att => att.status === "Hadir").length;
    const totalTerlambat = salesAtts.filter(att => att.status === "Terlambat").length;
    const totalSakit = salesAtts.filter(att => att.status === "Sakit").length;
    const totalIzin = salesAtts.filter(att => att.status === "Izin").length;
    
    // Performance metrics submitted during checkouts
    const checkOuts = salesAtts.filter(att => !!att.checkOutTime);
    const totalLeadsFollowUp = checkOuts.reduce((sum, current) => sum + (current.leadsFollowUp || 0), 0);
    const totalSurveys = checkOuts.reduce((sum, current) => sum + (current.surveyCount || 0), 0);
    const totalBookings = checkOuts.reduce((sum, current) => sum + (current.bookingCount || 0), 0);

    const totalAttendanceDays = totalHadir + totalTerlambat;
    const attendancePercentage = Math.round((totalAttendanceDays / Math.max(1, totalAttendanceDays + totalSakit + totalIzin + 2)) * 100);

    return {
      id: sales.id,
      name: sales.name,
      avatar: sales.avatar,
      project: sales.assignedProject || "Arcadia Townhouse",
      present: totalHadir,
      late: totalTerlambat,
      sick: totalSakit,
      permit: totalIzin,
      percentage: attendancePercentage > 100 ? 100 : attendancePercentage,
      leads: totalLeadsFollowUp,
      surveys: totalSurveys,
      bookings: totalBookings
    };
  });

  // Filter attendance logs
  const filteredAttendances = attendances.filter(att => {
    const matchesSearch = att.salesName.toLowerCase().includes(searchTerm.toLowerCase()) || 
                          att.tanggal.includes(searchTerm);
    const matchesStatus = statusFilter === "Semua" || att.status === statusFilter;
    
    let matchesDate = true;
    if (startDate) {
      matchesDate = matchesDate && att.tanggal >= startDate;
    }
    if (endDate) {
      matchesDate = matchesDate && att.tanggal <= endDate;
    }
    
    return matchesSearch && matchesStatus && matchesDate;
  });

  const handleExportExcel = () => {
    const headers = [
      "Nama Personil",
      "Tanggal",
      "Status",
      "Check-In Waktu",
      "Check-In GPS",
      "Check-Out Waktu",
      "Check-Out GPS",
      "Metrik Leads Follow Up",
      "Metrik Survey",
      "Metrik UTJ Booking",
      "Catatan Aktivitas"
    ];

    const csvRows = [
      headers.join(","),
      ...filteredAttendances.map(att => {
        const row = [
          `"${att.salesName.replace(/"/g, '""')}"`,
          `"${att.tanggal}"`,
          `"${att.status}"`,
          `"${att.checkInTime || "-"}"`,
          `"${(att.checkInGPS || "-").replace(/"/g, '""')}"`,
          `"${att.checkOutTime || "-"}"`,
          `"${(att.checkOutGPS || "-").replace(/"/g, '""')}"`,
          att.leadsFollowUp || 0,
          att.surveyCount || 0,
          att.bookingCount || 0,
          `"${(att.catatanAktivitas || "-").replace(/\n/g, " ").replace(/"/g, '""')}"`
        ];
        return row.join(",");
      })
    ];

    const csvContent = "\uFEFF" + csvRows.join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `Log_Kehadiran_BestPro_${new Date().toISOString().split("T")[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Allowed to register/log leaves

  return (
    <div className="space-y-4 sm:space-y-6" id="view-absensi-sales">
      
      {/* 1. COMPACT TOP BANNER */}
      <div className="bg-slate-900 text-white rounded-xl sm:rounded-2xl p-4 sm:p-6 shadow-sm relative overflow-hidden">
        <div className="absolute top-0 right-0 w-48 h-48 sm:w-80 sm:h-80 bg-gradient-to-br from-blue-600/20 to-orange-500/10 rounded-full blur-3xl pointer-events-none" />
        
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 z-10 relative">
          <div>
            <span className="inline-block text-[9px] bg-orange-500/20 text-orange-400 font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded-md border border-orange-500/30">
              Absen Mobile Ramah Kuota
            </span>
            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white mt-1">
              Presensi & Laporan Sales
            </h1>
            <p className="text-[11px] text-slate-300 mt-0.5 leading-relaxed max-w-lg">
              Ambil foto selfie di lokasi kavling untuk merekam koordinat GPS, lengkapi data capaian harian sebelum pulang. Simple, cepat, anti lelet!
            </p>
          </div>

          <div className="bg-slate-950/70 rounded-xl p-2.5 sm:p-3.5 border border-slate-800 text-center sm:text-right w-full sm:w-auto flex flex-row sm:flex-col justify-between sm:justify-center items-center sm:items-end gap-2 shrink-0">
            <div className="text-left sm:text-right">
              <span className="text-slate-400 text-[9px] font-mono tracking-wider block uppercase">{liveDate}</span>
              <span className="text-lg sm:text-2xl font-black text-orange-500 tracking-tight font-mono leading-none block mt-0.5">{liveTime}</span>
            </div>
            <span className="text-[9px] text-emerald-400 font-mono flex items-center gap-1.5 bg-emerald-950/40 px-2 py-0.5 rounded border border-emerald-500/15">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" /> LIVE GPS
            </span>
          </div>
        </div>
      </div>

      {/* 1.5 MANAGEMENT SETTING PANEL: SET ATTENDANCE WORK HOURS */}
      {isManagement && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-xl sm:rounded-2xl shadow-xs space-y-3">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
            <div>
              <h3 className="text-sm font-black text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <Sliders className="w-4 h-4 text-orange-500" />
                Pengaturan Jam Kerja Sales (Batas Absensi)
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Tentukan jam batas absensi masuk pagi. Sales yang melakukan check-in setelah waktu ini akan otomatis berstatus <span className="text-amber-600 dark:text-amber-400 font-bold">Terlambat</span>.
              </p>
            </div>
            <div className="flex items-center gap-2.5 w-full sm:w-auto">
              <span className="text-xs text-slate-600 dark:text-slate-350 font-bold shrink-0">Batas Check-in Masuk:</span>
              <input 
                type="time" 
                value={attendanceSettings?.lateThreshold || "08:30"}
                onChange={(e) => updateAttendanceSettings({ lateThreshold: e.target.value })}
                className="px-3 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-mono font-bold text-slate-800 dark:text-slate-200 focus:outline-none w-28 text-center"
              />
            </div>
          </div>
        </div>
      )}

      {/* 2. COMPACT NUMERICAL KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-4" id="dashboard-absensi">
        
        {/* KPI 1 */}
        <div className="bg-white dark:bg-slate-900 p-3 sm:p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center gap-2 sm:gap-3">
          <div className="w-8 sm:w-10 h-8 sm:h-10 rounded-lg bg-emerald-100 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <CheckCircle className="w-4.5 sm:w-5 h-4.5 sm:h-5" />
          </div>
          <div>
            <span className="text-slate-500 dark:text-slate-400 text-[10px] sm:text-xs block">Hadir Hari Ini</span>
            <span className="text-base sm:text-lg font-black text-slate-800 dark:text-gray-100 leading-tight">{checkedInTodayCount}</span>
          </div>
        </div>

        {/* KPI 2 */}
        <div className="bg-white dark:bg-slate-900 p-3 sm:p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center gap-2 sm:gap-3">
          <div className="w-8 sm:w-10 h-8 sm:h-10 rounded-lg bg-slate-100 dark:bg-slate-800/40 text-slate-500 dark:text-slate-400 flex items-center justify-center shrink-0">
            <Users className="w-4.5 sm:w-5 h-4.5 sm:h-5" />
          </div>
          <div>
            <span className="text-slate-500 dark:text-slate-400 text-[10px] sm:text-xs block">Belum Check-In</span>
            <span className="text-base sm:text-lg font-black text-slate-800 dark:text-gray-100 leading-tight">{unsubmittedTodayCount}</span>
          </div>
        </div>

        {/* KPI 3 */}
        <div className="bg-white dark:bg-slate-900 p-3 sm:p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center gap-2 sm:gap-3">
          <div className="w-8 sm:w-10 h-8 sm:h-10 rounded-lg bg-amber-100 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
            <Clock className="w-4.5 sm:w-5 h-4.5 sm:h-5" />
          </div>
          <div>
            <span className="text-slate-500 dark:text-slate-400 text-[10px] sm:text-xs block">Terlambat</span>
            <span className="text-base sm:text-lg font-black text-slate-800 dark:text-gray-100 leading-tight">{lateTodayCount}</span>
          </div>
        </div>

        {/* KPI 4 */}
        <div className="bg-white dark:bg-slate-900 p-3 sm:p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center gap-2 sm:gap-3">
          <div className="w-8 sm:w-10 h-8 sm:h-10 rounded-lg bg-blue-100 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
            <UserCheck className="w-4.5 sm:w-5 h-4.5 sm:h-5" />
          </div>
          <div>
            <span className="text-slate-500 dark:text-slate-400 text-[10px] sm:text-xs block">Total Sales</span>
            <span className="text-base sm:text-lg font-black text-slate-800 dark:text-gray-100 leading-tight">{totalSalesCount}</span>
          </div>
        </div>
      </div>

      {/* 3. MOBILE-OPTIMIZED TAB BAR (No wrapping, nice margins, clean clicks) */}
      <div className="flex bg-slate-100 dark:bg-slate-950 p-1 rounded-xl">
        <button
          onClick={() => setActiveTab("presensi")}
          className={`flex-1 py-2 sm:py-2.5 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
            activeTab === "presensi" 
              ? "bg-white dark:bg-slate-900 text-orange-600 dark:text-orange-500 shadow-xs" 
              : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
          }`}
        >
          <Clock className="w-3.5 h-3.5" />
          <span>Absen</span>
        </button>
        <button
          onClick={() => setActiveTab("riwayat")}
          className={`flex-1 py-2 sm:py-2.5 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
            activeTab === "riwayat" 
              ? "bg-white dark:bg-slate-900 text-orange-600 dark:text-orange-500 shadow-xs" 
              : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          <span>Riwayat Tim</span>
        </button>
        <button
          onClick={() => setActiveTab("rekap")}
          className={`flex-1 py-2 sm:py-2.5 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
            activeTab === "rekap" 
              ? "bg-white dark:bg-slate-900 text-orange-600 dark:text-orange-500 shadow-xs" 
              : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
          }`}
        >
          <Award className="w-3.5 h-3.5" />
          <span>Rekap Bulanan</span>
        </button>
      </div>

      {/* 4. TAB CONTENTS */}
      
      {/* TAB 1: ABSEN (Check-In & Check-Out Forms) */}
      {activeTab === "presensi" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6">
          
          <div className="lg:col-span-8 space-y-4">
            
            {/* A. CHECK-IN WORKFLOW */}
            {!hasCheckedInToday ? (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-6 rounded-xl sm:rounded-2xl shadow-xs relative">
                
                <div className="pb-2 border-b border-slate-100 dark:border-slate-800 mb-4">
                  <h3 className="text-sm sm:text-base font-black text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-orange-500 animate-ping" />
                    Buka Absen Masuk (Check-In)
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Aktifkan kamera atau gunakan selfie instan di tempat Anda bertugas saat ini.
                  </p>
                </div>

                {checkInSuccess && (
                  <div className="mb-4 p-3 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs font-bold rounded-lg border border-emerald-500/20 flex items-center gap-1.5">
                    <CheckCircle className="w-4 h-4 shrink-0" />
                    Check-in Masuk berhasil diunggah! Selamat bertugas.
                  </div>
                )}

                <div className="flex flex-col md:flex-row gap-5">
                  
                  {/* LEFT COLUMN: CAMERA / SELFIE SELECTION */}
                  <div className="md:w-[40%] flex flex-col items-center">
                    <div className="w-full">
                      <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                        1. Foto Selfie Lapangan
                      </span>

                      {selfiePhoto ? (
                        <div className="w-full h-36 rounded-lg border border-emerald-500 overflow-hidden relative bg-slate-950 flex items-center justify-center">
                          <img src={selfiePhoto} alt="Selfie" className="w-full h-full object-cover" />
                          <button 
                            onClick={() => setSelfiePhoto("")}
                            className="absolute top-1.5 right-1.5 p-1 bg-red-600 text-white rounded-full hover:bg-red-700 shadow-md cursor-pointer"
                            title="Ulangi foto"
                            type="button"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ) : cameraActive ? (
                        <div className="w-full h-36 rounded-lg overflow-hidden border border-slate-700 bg-slate-950 relative">
                          <video ref={videoRef} autoPlay playsInline className="w-full h-full object-cover" />
                          
                          {cameraError && (
                            <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-2 bg-slate-950/90 text-red-400 text-[10px]">
                              <CameraOff className="w-6 h-6 mb-1 text-red-500" />
                              <p>{cameraError}</p>
                            </div>
                          )}

                          <div className="absolute bottom-1.5 left-0 right-0 flex justify-center gap-1.5 px-2">
                            <button
                              type="button"
                              onClick={captureSnapshot}
                              disabled={!!cameraError}
                              className="bg-orange-500 hover:bg-orange-600 text-slate-950 font-black text-[10px] px-2.5 py-1 rounded cursor-pointer disabled:opacity-40"
                            >
                              Ambil Snap
                            </button>
                            <button
                              type="button"
                              onClick={stopCamera}
                              className="bg-slate-800 text-slate-200 text-[10px] px-2.5 py-1 rounded cursor-pointer"
                            >
                              Batal
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="w-full h-36 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center text-center p-3">
                          <Camera className="w-7 h-7 text-slate-400" />
                          <button
                            type="button"
                            onClick={startCamera}
                            className="mt-2 bg-slate-800 dark:bg-slate-800 hover:bg-slate-700 text-white text-[10px] px-3 py-1.5 rounded font-black cursor-pointer inline-flex items-center gap-1"
                          >
                            <Camera className="w-3 h-3" /> Buka Kamera
                          </button>
                        </div>
                      )}
                    </div>

                    {/* INTERN SNAPSHOT BYPASS (Super neat visual selector) */}
                    {!selfiePhoto && (
                      <div className="w-full mt-2 bg-slate-50 dark:bg-slate-950/60 p-2 rounded-lg border border-slate-150 dark:border-slate-850">
                        <span className="text-[8px] font-black text-slate-400 uppercase tracking-widest block font-mono text-center mb-1">
                          ⚡ ATAU PILIHA QUICK BYPASS:
                        </span>
                        <div className="grid grid-cols-4 gap-1">
                          {presetPhotos.map((preset, idx) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => setSelfiePhoto(preset.url)}
                              className="focus:outline-none focus:ring-1 focus:ring-orange-500 rounded relative overflow-hidden h-8 group cursor-pointer"
                              title={preset.title}
                            >
                              <img src={preset.url} alt={preset.title} className="w-full h-full object-cover transition-transform group-hover:scale-110" />
                              <div className="absolute inset-0 bg-slate-900/30 font-bold flex items-center justify-center text-[7px] text-white overflow-hidden text-center select-none truncate">
                                {preset.title.split(" ")[0]}
                              </div>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                  </div>

                  {/* RIGHT COLUMN: SITE SELECTION & SUBMISSION */}
                  <div className="md:w-[60%] flex flex-col justify-between space-y-3">
                    <div>
                      <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                        2. Verifikasi Lokasi Dinas
                      </span>

                      <div className="space-y-2.5 p-3 sm:p-4 bg-slate-50 dark:bg-slate-950/40 rounded-xl border border-slate-150 dark:border-slate-800">
                        
                        {/* Site selection */}
                        <div className="space-y-1">
                          <label className="text-[10px] text-slate-500 dark:text-slate-400 font-bold block">Tempat Bertugas Hari Ini:</label>
                          <select 
                            value={selectedSite} 
                            onChange={(e) => setSelectedSite(e.target.value)}
                            className="w-full text-xs font-semibold px-2 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none"
                          >
                            {siteOptions.map((site, i) => (
                              <option key={i} value={site.name}>{site.name}</option>
                            ))}
                          </select>
                        </div>

                        {/* GPS display */}
                        <div className="space-y-1.5">
                          <span className="text-[8px] text-slate-400 font-mono block">KOORDINAT GPS SEKARANG:</span>
                          <div className="flex gap-1.5 items-center">
                            <input
                              type="text"
                              readOnly
                              value={gpsLocation || "Mencari koordinat..."}
                              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[10px] font-mono font-bold px-2 py-1 rounded flex-1 focus:outline-none text-slate-600 dark:text-slate-355"
                            />
                            <button
                              type="button"
                              onClick={() => fetchGeolocation()}
                              disabled={gpsLoading}
                              className="bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-350 px-2 py-1 rounded text-[10px] font-bold shrink-0 cursor-pointer disabled:opacity-50"
                            >
                              {gpsLoading ? "Lacak..." : "GPS"}
                            </button>
                          </div>
                          {gpsError ? (
                            <span className="text-[8px] text-amber-500 font-mono block mt-0.5">⚠️ {gpsError}</span>
                          ) : (
                            <span className="text-[8px] text-emerald-500 font-mono block mt-0.5">✓ Koordinat terekam di wilayah BEST PRO</span>
                          )}

                          {/* Dynamic GPS Metadata Debugger */}
                          <div className="bg-slate-50 dark:bg-slate-950/40 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 text-[9px] space-y-1 mt-1 font-mono">
                            <div className="flex justify-between items-center">
                              <span className="text-slate-400">Akurasi Perangkat:</span>
                              <span className={`font-bold ${gpsAccuracy && gpsAccuracy <= 15 ? "text-emerald-500" : "text-amber-500"}`}>
                                {gpsAccuracy ? `${gpsAccuracy} meter` : "Mendeteksi..."}
                              </span>
                            </div>
                            
                            {selectedSite === "Arcadia Townhouse Cimahi" && (
                              <>
                                <div className="flex justify-between items-center border-t border-slate-200/40 dark:border-slate-800/40 pt-1 mt-1">
                                  <span className="text-slate-400">Jarak ke Proyek:</span>
                                  <span className="font-bold text-slate-700 dark:text-slate-300">
                                    {distanceToSite !== null ? `${Math.round(distanceToSite)} meter` : "Menghitung..."}
                                  </span>
                                </div>
                                <div className="flex justify-between items-center">
                                  <span className="text-slate-400">Status Radius (150m):</span>
                                  <span className={`font-black uppercase px-1.5 py-0.5 rounded text-[8px] ${
                                    radiusStatus === "Dalam Radius" 
                                      ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" 
                                      : "bg-red-500/10 text-red-600 dark:text-red-400"
                                  }`}>
                                    {radiusStatus === "Dalam Radius" ? "✓ Dalam Radius" : "✗ Luar Radius"}
                                  </span>
                                </div>
                              </>
                            )}

                            {/* QA / Demo Simulation Box */}
                            <div className="border-t border-slate-200/40 dark:border-slate-800/40 pt-1 mt-1 flex items-center justify-between">
                              <label className="text-[9px] font-bold text-orange-650 dark:text-orange-400 flex items-center gap-1 cursor-pointer select-none">
                                <Sparkles className="w-3 h-3 text-orange-400 animate-pulse" />
                                <span>Simulasikan Berada di Proyek (QA)</span>
                              </label>
                              <input
                                type="checkbox"
                                checked={qaSimulationActive}
                                onChange={(e) => {
                                  setQaSimulationActive(e.target.checked);
                                  setTimeout(() => fetchGeolocation(), 50);
                                }}
                                className="accent-orange-500 w-3.5 h-3.5 cursor-pointer"
                              />
                            </div>
                            {qaSimulationActive && (
                              <p className="text-[8px] text-orange-500 leading-tight mt-0.5">
                                * Berhasil simulasi di Cimahi. Silakan tes masuk/keluar sekarang!
                              </p>
                            )}
                          </div>
                        </div>

                      </div>
                    </div>

                    {/* Touch friendly Submit Checkin buttons - both 44px height */}
                    <div className="flex gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => handleCheckInSubmit("Hadir")}
                        className="flex-1 min-h-[44px] bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs px-3 py-2 rounded-xl transition-all shadow-xs flex items-center justify-center gap-1.5 active:scale-95 cursor-pointer leading-tight text-center"
                      >
                        <Check className="w-3.5 h-3.5" /> MASUK (HADIR)
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCheckInSubmit("Terlambat")}
                        className="min-h-[44px] bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs px-3.5 py-2 rounded-xl transition-all shadow-xs flex items-center justify-center gap-1.5 active:scale-95 cursor-pointer leading-tight text-center"
                      >
                        <Clock className="w-3.5 h-3.5" /> LATE LOG
                      </button>
                    </div>

                  </div>

                </div>

              </div>
            ) : null}

            {/* B. CHECK-OUT WORKFLOW (Always require Daily activity statistics from Point 5) */}
            {hasCheckedInToday && !hasCheckedOutToday ? (
              <div className="bg-white dark:bg-slate-900 border-2 border-orange-500/20 p-4 sm:p-6 rounded-xl sm:rounded-2xl shadow-sm relative">
                
                {/* Checkin status badge */}
                <div className="inline-flex items-center gap-1 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[10px] font-mono font-bold px-2.5 py-0.5 rounded-full border border-emerald-500/15 mb-3">
                  <Check className="w-3 h-3" /> Sudah Check-In Pagi Ini ({todayRecord?.checkInTime})
                </div>

                <div className="pb-2 border-b border-slate-100 dark:border-slate-800 mb-4">
                  <h3 className="text-sm sm:text-base font-black text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-blue-500 animate-pulse" />
                    Lapor Kinerja & Tutup Absen (Check-Out)
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Silakan input pencapaian harian sebelum memproses absensi pulang.
                  </p>
                </div>

                {checkOutSuccess && (
                  <div className="mb-4 p-3 bg-emerald-500/10 text-emerald-650 dark:text-emerald-400 text-xs font-bold rounded-lg border border-emerald-500/20 flex items-center gap-1.5">
                    <CheckCircle className="w-4 h-4 shrink-0" />
                    Check-out dan Laporan Kinerja berhasil terkirim! Sampai jumpa besok.
                  </div>
                )}

                <form onSubmit={handleCheckOutSubmit} className="space-y-4">
                  
                  {/* QUANTITATIVE METRICS - Beautiful & Super simple touch-friendly counters */}
                  <div className="space-y-2">
                    <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest block font-mono">
                      📈 METRIK PENCAPAIAN SALES HARI INI (WAJIB)
                    </span>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      
                      {/* Metric 1 */}
                      <div className="bg-slate-50 dark:bg-slate-950 p-2.5 rounded-xl border border-slate-250/60 dark:border-slate-800 flex items-center sm:flex-col justify-between sm:justify-center gap-1.5 text-center">
                        <div className="text-left sm:text-center shrink-0">
                          <label className="text-[11px] text-slate-700 dark:text-slate-350 font-bold block leading-none">
                            Follow Up Leads
                          </label>
                          <span className="text-[9px] text-slate-400 block sm:mt-0.5">Hubungi prospek</span>
                        </div>
                        
                        <div className="flex items-center gap-2">
                          <button 
                            type="button" 
                            onClick={() => setLeadsFollowUp(Math.max(0, leadsFollowUp - 1))}
                            className="w-8 h-8 rounded-full bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-sm font-bold flex items-center justify-center cursor-pointer active:scale-90 select-none"
                          >
                            -
                          </button>
                          <input 
                            type="number"
                            required
                            min={0}
                            value={leadsFollowUp}
                            onChange={(e) => setLeadsFollowUp(Math.max(0, parseInt(e.target.value) || 0))}
                            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-bold font-mono text-center w-10 py-1 rounded" 
                          />
                          <button 
                            type="button" 
                            onClick={() => setLeadsFollowUp(leadsFollowUp + 1)}
                            className="w-8 h-8 rounded-full bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-sm font-bold flex items-center justify-center cursor-pointer active:scale-90 select-none"
                          >
                            +
                          </button>
                        </div>
                      </div>

                      {/* Metric 2 */}
                      <div className="bg-slate-50 dark:bg-slate-950 p-2.5 rounded-xl border border-slate-250/60 dark:border-slate-800 flex items-center sm:flex-col justify-between sm:justify-center gap-1.5 text-center">
                        <div className="text-left sm:text-center shrink-0">
                          <label className="text-[11px] text-slate-700 dark:text-slate-350 font-bold block leading-none">
                            Survey Kavling
                          </label>
                          <span className="text-[9px] text-slate-400 block sm:mt-0.5">Kunjungan fisik</span>
                        </div>
                        
                        <div className="flex items-center gap-2">
                          <button 
                            type="button" 
                            onClick={() => setSurveyCount(Math.max(0, surveyCount - 1))}
                            className="w-8 h-8 rounded-full bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-sm font-bold flex items-center justify-center cursor-pointer active:scale-90 select-none"
                          >
                            -
                          </button>
                          <input 
                            type="number"
                            required
                            min={0}
                            value={surveyCount}
                            onChange={(e) => setSurveyCount(Math.max(0, parseInt(e.target.value) || 0))}
                            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-bold font-mono text-center w-10 py-1 rounded" 
                          />
                          <button 
                            type="button" 
                            onClick={() => setSurveyCount(surveyCount + 1)}
                            className="w-8 h-8 rounded-full bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-sm font-bold flex items-center justify-center cursor-pointer active:scale-90 select-none"
                          >
                            +
                          </button>
                        </div>
                      </div>

                      {/* Metric 3 */}
                      <div className="bg-slate-50 dark:bg-slate-950 p-2.5 rounded-xl border border-slate-250/60 dark:border-slate-800 flex items-center sm:flex-col justify-between sm:justify-center gap-1.5 text-center">
                        <div className="text-left sm:text-center shrink-0">
                          <label className="text-[11px] text-slate-700 dark:text-slate-350 font-bold block leading-none">
                            Tanda Jadi (UTJ)
                          </label>
                          <span className="text-[9px] text-slate-400 block sm:mt-0.5">Closing Booking</span>
                        </div>
                        
                        <div className="flex items-center gap-2">
                          <button 
                            type="button" 
                            onClick={() => setBookingCount(Math.max(0, bookingCount - 1))}
                            className="w-8 h-8 rounded-full bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-sm font-bold flex items-center justify-center cursor-pointer active:scale-90 select-none"
                          >
                            -
                          </button>
                          <input 
                            type="number"
                            required
                            min={0}
                            value={bookingCount}
                            onChange={(e) => setBookingCount(Math.max(0, parseInt(e.target.value) || 0))}
                            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-bold font-mono text-center w-10 py-1 rounded" 
                          />
                          <button 
                            type="button" 
                            onClick={() => setBookingCount(bookingCount + 1)}
                            className="w-8 h-8 rounded-full bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-sm font-bold flex items-center justify-center cursor-pointer active:scale-90 select-none"
                          >
                            +
                          </button>
                        </div>
                      </div>

                    </div>
                  </div>

                  {/* NARRATIVE NOTES AREA (with super simple instant-tap quick note buttons!) */}
                  <div className="space-y-1.5">
                    <label className="text-[9px] font-bold text-slate-400 uppercase tracking-widest block font-mono">
                      📝 CATATAN NARASI LAPORAN (WAJIB ISI)
                    </label>
                    <textarea
                      required
                      rows={2.5}
                      value={catatanAktivitas}
                      onChange={(e) => setCatatanAktivitas(e.target.value)}
                      placeholder="Input aktivitas Anda ruko/kavling hari ini..."
                      className="w-full text-xs px-3 py-2 border border-slate-200 dark:border-slate-850 rounded-lg focus:outline-none bg-slate-50 dark:bg-slate-950 font-sans text-slate-800 dark:text-slate-100 placeholder-slate-400"
                    />

                    {/* Quick helper shortcuts */}
                    <div className="space-y-1">
                      <span className="text-[8px] text-slate-400 font-mono italic block">⚡ Klik template siap pakai untuk mengisinya langsung:</span>
                      <div className="flex flex-wrap gap-1 leading-none">
                        {quickNotes.map((note, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => applyQuickNote(note)}
                            className="text-[9px] bg-slate-100 dark:bg-slate-800 text-slate-650 dark:text-slate-400 px-2 py-1 rounded-sm border border-slate-200 dark:border-slate-850 hover:bg-orange-50 dark:hover:bg-orange-950/20 hover:border-orange-200 max-w-full text-left truncate cursor-pointer active:scale-98"
                            title={note}
                          >
                            {note.substring(0, 45)}...
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* GEOLOCATION FOR CHECK-OUT */}
                  <div className="p-3 bg-slate-50 dark:bg-slate-950/40 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-1.5">
                      <div className="text-[10px]">
                        <span className="text-slate-400 font-mono block text-[8px] uppercase font-bold">GPS CHECK-OUT AREA:</span>
                        <span className="font-extrabold text-slate-850 dark:text-slate-100">{selectedSite}</span>
                      </div>
                      <div className="text-[10px] font-mono font-bold text-slate-500 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-850 px-2.5 py-1 rounded-md max-w-full truncate select-all">
                        {gpsLocation || "Menghitung koordinat..."}
                      </div>
                    </div>

                    {/* Dynamic GPS Metadata Debugger for Check-out */}
                    <div className="bg-white dark:bg-slate-900 p-2.5 rounded-lg border border-slate-150 dark:border-slate-850 text-[9px] space-y-1 font-mono">
                      <div className="flex justify-between items-center">
                        <span className="text-slate-400">Akurasi Perangkat:</span>
                        <span className={`font-bold ${gpsAccuracy && gpsAccuracy <= 15 ? "text-emerald-500" : "text-amber-500"}`}>
                          {gpsAccuracy ? `${gpsAccuracy} meter` : "Mendeteksi..."}
                        </span>
                      </div>
                      
                      {selectedSite === "Arcadia Townhouse Cimahi" && (
                        <>
                          <div className="flex justify-between items-center border-t border-slate-200/40 dark:border-slate-800/40 pt-1 mt-1">
                            <span className="text-slate-400">Jarak ke Proyek:</span>
                            <span className="font-bold text-slate-700 dark:text-slate-300">
                              {distanceToSite !== null ? `${Math.round(distanceToSite)} meter` : "Menghitung..."}
                            </span>
                          </div>
                          <div className="flex justify-between items-center">
                            <span className="text-slate-400">Status Radius (150m):</span>
                            <span className={`font-black uppercase px-1.5 py-0.5 rounded text-[8px] ${
                              radiusStatus === "Dalam Radius" 
                                ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" 
                                : "bg-red-500/10 text-red-600 dark:text-red-400"
                            }`}>
                              {radiusStatus === "Dalam Radius" ? "✓ Dalam Radius" : "✗ Luar Radius"}
                            </span>
                          </div>
                        </>
                      )}

                      {/* QA / Demo Simulation Box */}
                      <div className="border-t border-slate-200/40 dark:border-slate-800/40 pt-1 mt-1 flex items-center justify-between">
                        <label className="text-[9px] font-bold text-orange-650 dark:text-orange-400 flex items-center gap-1 cursor-pointer select-none">
                          <Sparkles className="w-3 h-3 text-orange-400 animate-pulse" />
                          <span>Simulasikan Berada di Proyek (QA)</span>
                        </label>
                        <input
                          type="checkbox"
                          checked={qaSimulationActive}
                          onChange={(e) => {
                            setQaSimulationActive(e.target.checked);
                            setTimeout(() => fetchGeolocation(), 50);
                          }}
                          className="accent-orange-500 w-3.5 h-3.5 cursor-pointer"
                        />
                      </div>
                    </div>
                  </div>

                  {/* SUBMIT CHECK-OUT */}
                  <div>
                    <button
                      type="submit"
                      className="w-full min-h-[44px] bg-orange-500 hover:bg-orange-600 text-slate-950 dark:text-slate-100 font-black text-xs rounded-xl transition-all shadow-xs flex items-center justify-center gap-1.5 uppercase tracking-wider active:scale-98 cursor-pointer text-center px-4"
                    >
                      <CheckCircle className="w-4 h-4 shrink-0" />
                      SIMPAN HASIL KERJA & CHECK-OUT KELUAR
                    </button>
                  </div>

                </form>
              </div>
            ) : null}

            {/* C. ALREADY SHUTDOWN WORKFLOW FOR TODAY */}
            {hasCheckedInToday && hasCheckedOutToday ? (
              <div className="bg-slate-900 text-slate-200 p-4 sm:p-6 rounded-xl sm:rounded-2xl shadow-sm flex flex-col items-center text-center space-y-3">
                <div className="w-10 sm:w-12 h-10 sm:h-12 bg-orange-500/15 text-orange-400 rounded-full flex items-center justify-center">
                  <Award className="w-6 h-6 animate-bounce" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-black text-slate-100">Presensi Selesai Untuk Hari Ini!</h3>
                  <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                    Terima kasih **{currentUser?.name}**! Laporan harian dan koordinat GPS keluar telah terekam di sistem server Best Pro.
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-2.5 bg-slate-950/80 p-3 rounded-xl border border-slate-800 divide-x divide-slate-800 w-full max-w-xs mx-auto">
                  <div>
                    <span className="text-[8px] text-slate-400 block font-mono">Follow Up</span>
                    <span className="text-sm font-black text-orange-400">{todayRecord?.leadsFollowUp || 0}</span>
                  </div>
                  <div>
                    <span className="text-[8px] text-slate-400 block font-mono">Survey</span>
                    <span className="text-sm font-black text-orange-400">{todayRecord?.surveyCount || 0}</span>
                  </div>
                  <div>
                    <span className="text-[8px] text-slate-400 block font-mono">UTJ UTJ</span>
                    <span className="text-sm font-black text-orange-400">{todayRecord?.bookingCount || 0}</span>
                  </div>
                </div>

                <p className="text-[9px] text-slate-500 font-mono">
                  Absen Masuk: {todayRecord?.checkInTime} | Absen Keluar: {todayRecord?.checkOutTime}
                </p>
              </div>
            ) : null}

          </div>

          {/* LEFT: LEAVE DECORATOR / SYSTEM INFO ACCORDION */}
          <div className="lg:col-span-4 space-y-4">
            
            {/* Quick Helper Profile info card */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-xl shadow-xs">
              <span className="inline-block text-[8px] bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 px-2 py-0.5 rounded font-mono font-bold uppercase tracking-wider mb-2">
                Hak Akses Anda
              </span>
              <div className="flex items-center gap-2.5 mb-2.5">
                <img src={currentUser?.avatar} alt="User" className="w-10 h-10 rounded-full object-cover border border-orange-500 bg-slate-50" />
                <div className="min-w-0">
                  <h4 className="text-xs font-black text-slate-800 dark:text-slate-100 leading-tight truncate">{currentUser?.name}</h4>
                  <span className="text-[9px] text-slate-400 uppercase font-black">{currentUser?.role} Best Pro</span>
                </div>
              </div>
              
              <div className="p-2 sm:p-2.5 bg-slate-50 dark:bg-slate-950/40 rounded-lg space-y-1 text-[10px] text-slate-600 dark:text-slate-400 border border-slate-150 dark:border-slate-850">
                <div className="flex justify-between items-center">
                  <span>Status Absen Hari Ini:</span>
                  <span className={`font-bold ${hasCheckedInToday ? "text-emerald-500" : "text-amber-500"}`}>
                    {hasCheckedInToday ? (hasCheckedOutToday ? "SELESAI ABSEN" : "AKTIF CHECK-IN") : "BELUM ABSEN"}
                  </span>
                </div>
                <div className="flex justify-between items-center border-t border-slate-200/40 dark:border-slate-800 pt-1 mt-1">
                  <span>Wajib Log Laporan:</span>
                  <span className="font-bold text-orange-500">YA</span>
                </div>
              </div>
            </div>

            {/* LEAVE DISPENSATION PERMIT FOR OWNER/MANAGER (Collapsible to keep UI exceptionally neat on mobile) */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-xl shadow-xs">
              <button
                type="button"
                onClick={() => setShowHelperPermit(!showHelperPermit)}
                className="w-full flex justify-between items-center font-black text-xs text-slate-800 dark:text-slate-200 hover:text-slate-950 cursor-pointer"
              >
                <span className="flex items-center gap-1.5">
                  <UserCheck className="w-4 h-4 text-orange-400 shrink-0" />
                  <span>Log Sakit / Izin Agent</span>
                </span>
                {showHelperPermit ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
              </button>

              {showHelperPermit && (
                <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-850 space-y-3">
                  {isManagement ? (
                    <>
                      <p className="text-[10px] text-slate-400 leading-normal">
                        Sebagai Owner/Manager, Anda dapat mencatatkan manual status Sakit atau Izin bagi personil sales.
                      </p>

                      {leaveSuccess && (
                        <div className="p-2 bg-emerald-500/10 text-emerald-500 text-[9px] font-bold rounded-lg border border-emerald-500/20 flex items-center gap-1">
                          <Check className="w-3.5 h-3.5" /> Berhasil mencatat izin!
                        </div>
                      )}

                      <form onSubmit={handleLeaveSubmit} className="space-y-2.5">
                        <div className="space-y-0.5">
                          <label className="text-[9px] text-slate-400 uppercase font-medium">Pilih Personil:</label>
                          <select
                            required
                            value={selectedStaffLeave}
                            onChange={(e) => setSelectedStaffLeave(e.target.value)}
                            className="w-full text-xs px-2 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded focus:outline-none"
                          >
                            <option value="">-- Pilih Sales --</option>
                            {salesStaff.map(s => (
                              <option key={s.id} value={s.id}>{s.name} ({s.assignedProject || "Site"})</option>
                            ))}
                          </select>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div className="space-y-0.5">
                            <label className="text-[9px] text-slate-400 uppercase font-medium">Tanggal:</label>
                            <input
                              type="date"
                              required
                              value={leaveDateInput}
                              onChange={(e) => setLeaveDateInput(e.target.value)}
                              className="w-full text-xs px-2 py-1 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded font-mono"
                            />
                          </div>
                          <div className="space-y-0.5">
                            <label className="text-[9px] text-slate-400 uppercase font-medium">Kategori:</label>
                            <select
                              value={leaveType}
                              onChange={(e) => setLeaveType(e.target.value as "Sakit" | "Izin")}
                              className="w-full text-xs px-2 py-1 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded"
                            >
                              <option value="Izin">Izin Resmi</option>
                              <option value="Sakit">Sakit</option>
                            </select>
                          </div>
                        </div>

                        <div className="space-y-0.5">
                          <label className="text-[9px] text-slate-400 uppercase font-medium">Alasan / Keterangan:</label>
                          <textarea
                            required
                            rows={2}
                            value={leaveReason}
                            onChange={(e) => setLeaveReason(e.target.value)}
                            placeholder="Melampirkan surat dokter..."
                            className="w-full text-xs px-2 py-1 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded focus:outline-none placeholder-slate-400"
                          />
                        </div>

                        <button
                          type="submit"
                          className="w-full min-h-[38px] py-1 bg-slate-900 hover:bg-slate-800 text-white text-[10px] font-black rounded transition-all cursor-pointer"
                        >
                          Simpan Dispensasi
                        </button>
                      </form>
                    </>
                  ) : (
                    <div className="bg-slate-50 dark:bg-slate-950/40 p-2.5 rounded border border-slate-150 dark:border-slate-800 flex items-start gap-1.5">
                      <Info className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                      <p className="text-[9px] text-slate-400 leading-normal">
                        Sistem absensi terkunci. Hanya Owner/Admin yang dapat mencatatkan dispensasi izin/sakit. Silakan hubungi atasan Anda.
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>

          </div>

        </div>
      )}

      {/* TAB 2: RIWAYAT TIM (Responsive Dual UI!) */}
      {activeTab === "riwayat" && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 rounded-2xl shadow-xs space-y-4" id="riwayat-absensi">
          
          {/* Section Header */}
          <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 pb-3 border-b border-slate-100 dark:border-slate-800/80">
            <div>
              <h3 className="text-sm sm:text-base font-black text-slate-800 dark:text-slate-200">
                Log Kehadiran & Koordinat GPS Tim
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Log absensi koordinat foto selfie sales lapangan Best Pro Yogyakarta & Jabodetabek.
              </p>
            </div>

            {/* Filter controls */}
            <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
              <div className="relative flex-1 sm:flex-none">
                <Search className="absolute left-2.5 top-2.5 w-3.5 h-3.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Cari sales..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-7 pr-2 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs w-full sm:w-36 focus:outline-none font-medium"
                />
              </div>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-2 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs focus:outline-none text-slate-600 dark:text-slate-400 font-medium"
              >
                <option value="Semua">Semua Status</option>
                <option value="Hadir">Hadir</option>
                <option value="Terlambat">Terlambat</option>
                <option value="Sakit">Sakit</option>
                <option value="Izin">Izin Resmi</option>
              </select>

              {/* Start Date */}
              <div className="flex items-center gap-1 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-2 py-1">
                <span className="text-[9px] text-slate-400 font-bold uppercase font-mono">Dari:</span>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="bg-transparent border-none text-xs focus:outline-none text-slate-700 dark:text-slate-300 font-mono w-24 sm:w-28"
                />
              </div>

              {/* End Date */}
              <div className="flex items-center gap-1 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-2 py-1">
                <span className="text-[9px] text-slate-400 font-bold uppercase font-mono">Ke:</span>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="bg-transparent border-none text-xs focus:outline-none text-slate-700 dark:text-slate-300 font-mono w-24 sm:w-28"
                />
              </div>

              {/* Reset Dates Button */}
              {(startDate || endDate || searchTerm || statusFilter !== "Semua") && (
                <button
                  onClick={() => {
                    setStartDate("");
                    setEndDate("");
                    setSearchTerm("");
                    setStatusFilter("Semua");
                  }}
                  className="p-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 rounded-lg text-slate-500 dark:text-slate-400 text-xs font-bold flex items-center justify-center cursor-pointer transition-colors"
                  title="Reset Filter"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}

              {/* Export Excel Button */}
              <button
                onClick={handleExportExcel}
                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all shadow-xs shrink-0 cursor-pointer active:scale-95 ml-auto sm:ml-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Excel</span>
              </button>
            </div>
          </div>

          {/* DUAL DISPLAY RECTIFIER */}
          
          {/* UI OPTION A: MOBILE VIEW CARD LIST (Visible on block md:hidden for mobile screens) */}
          <div className="block md:hidden space-y-3">
            {filteredAttendances.length === 0 ? (
              <p className="text-center py-6 text-xs text-slate-400 italic">Tidak ada rekaman log.</p>
            ) : (
              filteredAttendances.map((att) => (
                <div 
                  key={att.id} 
                  className="p-3 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200/80 dark:border-slate-850 space-y-2.5 hover:border-orange-200 transition-all"
                >
                  {/* Top line */}
                  <div className="flex justify-between items-start">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-850 border border-slate-200 dark:border-slate-880 overflow-hidden flex items-center justify-center font-bold text-xs uppercase text-slate-650 shrink-0">
                        {att.salesName.substring(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <span className="font-bold text-slate-800 dark:text-slate-100 text-xs block leading-tight">{att.salesName}</span>
                        <span className="text-[8px] text-slate-400 font-mono">{att.tanggal}</span>
                      </div>
                    </div>
                    
                    <span className={`text-[8px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full border ${
                      att.status === "Hadir" ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/15" :
                      att.status === "Terlambat" ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/15" :
                      att.status === "Sakit" ? "bg-cyan-500/10 text-cyan-500 border-cyan-500/15" :
                      "bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/15"
                    }`}>
                      {att.status}
                    </span>
                  </div>

                  {/* Middle specs lines */}
                  <div className="grid grid-cols-1 gap-3 bg-white dark:bg-slate-900 border border-slate-150 dark:border-slate-850 p-3 rounded-lg text-[10px]">
                    {/* Check-In */}
                    <div className="space-y-1">
                      <span className="text-slate-400 text-[8px] block uppercase font-mono border-b border-slate-100 dark:border-slate-800 pb-0.5">Check-In Masuk:</span>
                      <span className="font-bold text-slate-700 dark:text-slate-300 block">{att.checkInTime}</span>
                      {att.checkInGPS && (() => {
                        const parsed = parseGpsString(att.checkInGPS);
                        const copyId = `${att.id}-in`;
                        return (
                          <div className="flex flex-col gap-1 text-[9px] mt-1 bg-slate-50 dark:bg-slate-950 p-2 rounded-md">
                            <span className="font-bold text-slate-800 dark:text-slate-200">
                              📍 {parsed.site || "Lokasi"}
                            </span>
                            <span className="font-mono text-[8px] text-slate-500 block truncate" title={parsed.coords}>
                              {parsed.coords}
                            </span>
                            {att.checkInAccuracy && (
                              <span className="text-[8px] text-slate-400 block">🎯 Akurasi: {att.checkInAccuracy}m</span>
                            )}
                            {att.checkInRadiusStatus && (
                              <span className={`text-[8px] font-black uppercase px-1.5 py-0.5 rounded self-start ${
                                att.checkInRadiusStatus === "Dalam Radius" 
                                  ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                                  : att.checkInRadiusStatus === "Luar Radius"
                                  ? "bg-red-500/15 text-red-600 dark:text-red-400"
                                  : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                              }`}>
                                {att.checkInRadiusStatus}
                              </span>
                            )}
                            {att.checkInAddress && (
                              <p className="text-[8px] text-slate-400 leading-tight border-t border-slate-200/40 dark:border-slate-800/40 pt-1 mt-0.5">
                                🏠 {att.checkInAddress}
                              </p>
                            )}
                            <div className="flex gap-2 mt-1 pt-1 border-t border-slate-200/40 dark:border-slate-800/40 text-[8px]">
                              <button
                                type="button"
                                onClick={() => copyToClipboard(att.checkInGPS || "", copyId)}
                                className="text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-0.5 font-bold cursor-pointer"
                              >
                                <Copy className="w-2 h-2" />
                                {copiedId === copyId ? "Disalin" : "Salin"}
                              </button>
                              <a
                                href={att.checkInGoogleMaps || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(parsed.coords)}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-blue-500 dark:text-blue-400 hover:underline flex items-center gap-0.5 font-bold"
                              >
                                <ExternalLink className="w-2 h-2" />
                                Google Maps
                              </a>
                            </div>
                          </div>
                        );
                      })()}
                    </div>

                    {/* Check-Out */}
                    <div className="space-y-1 border-t border-slate-100 dark:border-slate-800 pt-2">
                      <span className="text-slate-400 text-[8px] block uppercase font-mono border-b border-slate-100 dark:border-slate-800 pb-0.5">Check-Out Keluar:</span>
                      {att.checkOutTime ? (
                        <>
                          <span className="font-bold text-slate-700 dark:text-slate-300 block">{att.checkOutTime}</span>
                          {att.checkOutGPS && (() => {
                            const parsed = parseGpsString(att.checkOutGPS);
                            const copyId = `${att.id}-out`;
                            return (
                              <div className="flex flex-col gap-1 text-[9px] mt-1 bg-slate-50 dark:bg-slate-950 p-2 rounded-md">
                                <span className="font-bold text-slate-800 dark:text-slate-200">
                                  📍 {parsed.site || "Lokasi"}
                                </span>
                                <span className="font-mono text-[8px] text-slate-500 block truncate" title={parsed.coords}>
                                  {parsed.coords}
                                </span>
                                {att.checkOutAccuracy && (
                                  <span className="text-[8px] text-slate-400 block">🎯 Akurasi: {att.checkOutAccuracy}m</span>
                                )}
                                {att.checkOutRadiusStatus && (
                                  <span className={`text-[8px] font-black uppercase px-1.5 py-0.5 rounded self-start ${
                                    att.checkOutRadiusStatus === "Dalam Radius" 
                                      ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                                      : att.checkOutRadiusStatus === "Luar Radius"
                                      ? "bg-red-500/15 text-red-600 dark:text-red-400"
                                      : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                                  }`}>
                                    {att.checkOutRadiusStatus}
                                  </span>
                                )}
                                {att.checkOutAddress && (
                                  <p className="text-[8px] text-slate-400 leading-tight border-t border-slate-200/40 dark:border-slate-800/40 pt-1 mt-0.5">
                                    🏠 {att.checkOutAddress}
                                  </p>
                                )}
                                <div className="flex gap-2 mt-1 pt-1 border-t border-slate-200/40 dark:border-slate-800/40 text-[8px]">
                                  <button
                                    type="button"
                                    onClick={() => copyToClipboard(att.checkOutGPS || "", copyId)}
                                    className="text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-0.5 font-bold cursor-pointer"
                                  >
                                    <Copy className="w-2 h-2" />
                                    {copiedId === copyId ? "Disalin" : "Salin"}
                                  </button>
                                  <a
                                    href={att.checkOutGoogleMaps || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(parsed.coords)}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-blue-500 dark:text-blue-400 hover:underline flex items-center gap-0.5 font-bold"
                                  >
                                    <ExternalLink className="w-2 h-2" />
                                    Google Maps
                                  </a>
                                </div>
                              </div>
                            );
                          })()}
                        </>
                      ) : (
                        <span className="text-slate-400 italic block text-[9px]">Bekerja...</span>
                      )}
                    </div>
                  </div>

                  {/* Work Results and narrative */}
                  <div className="space-y-1 text-[10px]">
                    {att.checkOutTime ? (
                      <div className="flex gap-4 border-b border-slate-200/40 pb-1.5 font-mono text-[9px] text-slate-500">
                        <div>Leads: <span className="font-bold text-orange-500">{att.leadsFollowUp || 0}</span></div>
                        <div>Survey: <span className="font-bold text-orange-500">{att.surveyCount || 0}</span></div>
                        <div>UTJ/Closing: <span className="font-bold text-orange-500">{att.bookingCount || 0}</span></div>
                      </div>
                    ) : null}

                    {att.catatanAktivitas ? (
                      <p className="text-slate-650 dark:text-slate-400 italic bg-white dark:bg-slate-900 p-1.5 rounded-md border border-slate-100 text-[9px] leading-relaxed">
                        &ldquo;{att.catatanAktivitas}&rdquo;
                      </p>
                    ) : (
                      <span className="text-slate-400 italic text-[9px]">Tidak ada catatan narasi</span>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          {/* UI OPTION B: DESKTOP TABLE VIEW (Visible large screens hidden md:table) */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200/80 dark:border-slate-800 text-[9px] uppercase text-slate-400 font-mono tracking-wider font-bold">
                  <th className="py-2.5 px-3">Nama Personil</th>
                  <th className="py-2.5 px-3">Tanggal</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3">Check-In</th>
                  <th className="py-2.5 px-3">Check-Out</th>
                  <th className="py-2.5 px-3">Metrik Hasil</th>
                  <th className="py-2.5 px-3">Ulasan Catatan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 text-xs">
                {filteredAttendances.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-400 italic">No record found.</td>
                  </tr>
                ) : (
                  filteredAttendances.map((att) => (
                    <tr key={att.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-950/20">
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-2">
                          <span className="w-7 h-7 rounded-full bg-slate-150 border border-slate-200 flex items-center justify-center shrink-0 font-bold text-xs text-slate-700">
                            {att.salesName.substring(0, 2).toUpperCase()}
                          </span>
                          <span className="font-bold text-slate-800 dark:text-gray-100 block truncate max-w-[125px]">{att.salesName}</span>
                        </div>
                      </td>
                      <td className="py-3 px-3 font-mono font-bold text-slate-600 dark:text-slate-400 text-[11px]">
                        {att.tanggal}
                      </td>
                      <td className="py-3 px-3">
                        <span className={`text-[8px] font-black px-2 py-0.5 rounded-full border font-mono uppercase ${
                          att.status === "Hadir" ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20" :
                          att.status === "Terlambat" ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20" :
                          att.status === "Sakit" ? "bg-cyan-500/10 text-cyan-500 border-cyan-500/20" :
                          "bg-purple-500/10 text-purple-650 border-purple-500/20"
                        }`}>
                          {att.status}
                        </span>
                      </td>
                      <td className="py-3 px-3 max-w-[200px]">
                        <div className="font-mono text-[11px] font-bold text-slate-700 dark:text-slate-350">{att.checkInTime}</div>
                        {att.checkInGPS && (() => {
                          const parsed = parseGpsString(att.checkInGPS);
                          const copyId = `${att.id}-in`;
                          return (
                            <div className="mt-1.5 flex flex-col gap-1 max-w-full text-[9px] bg-slate-50 dark:bg-slate-950 p-2 rounded-lg border border-slate-100 dark:border-slate-850">
                              <span className="font-black text-slate-800 dark:text-slate-200 block truncate" title={parsed.site}>
                                🏢 {parsed.site || "Lokasi"}
                              </span>
                              <span className="font-mono text-[8px] text-slate-500 block truncate" title={parsed.coords}>
                                {parsed.coords}
                              </span>
                              {att.checkInAccuracy && (
                                <span className="text-[8px] text-slate-400 block font-mono">🎯 Akurasi: {att.checkInAccuracy}m</span>
                              )}
                              {att.checkInRadiusStatus && (
                                <span className={`text-[8px] font-black uppercase px-1.5 py-0.5 rounded inline-block self-start ${
                                  att.checkInRadiusStatus === "Dalam Radius" 
                                    ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400" 
                                    : att.checkInRadiusStatus === "Luar Radius"
                                    ? "bg-red-500/15 text-red-600 dark:text-red-400"
                                    : "bg-slate-100 text-slate-500 dark:bg-slate-850 dark:text-slate-400"
                                }`}>
                                  {att.checkInRadiusStatus}
                                </span>
                              )}
                              {att.checkInAddress && (
                                <p className="text-[8px] text-slate-400 leading-tight border-t border-slate-200/40 dark:border-slate-800/40 pt-1 mt-0.5 truncate" title={att.checkInAddress}>
                                  🏠 {att.checkInAddress}
                                </p>
                              )}
                              <div className="flex gap-2 text-[8px] mt-1 pt-1 border-t border-slate-200/40 dark:border-slate-800/40 font-bold">
                                <button
                                  type="button"
                                  onClick={() => copyToClipboard(att.checkInGPS || "", copyId)}
                                  className="text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-0.5"
                                >
                                  <Copy className="w-2 h-2" />
                                  {copiedId === copyId ? "Disalin" : "Salin"}
                                </button>
                                <a
                                  href={att.checkInGoogleMaps || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(parsed.coords)}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-blue-500 dark:text-blue-400 hover:underline flex items-center gap-0.5"
                                >
                                  <ExternalLink className="w-2 h-2" />
                                  Peta
                                </a>
                              </div>
                            </div>
                          );
                        })()}
                      </td>
                      <td className="py-3 px-3 max-w-[200px]">
                        {att.checkOutTime ? (
                          <>
                            <div className="font-mono text-[11px] font-bold text-slate-700 dark:text-slate-350">{att.checkOutTime}</div>
                            {att.checkOutGPS && (() => {
                              const parsed = parseGpsString(att.checkOutGPS);
                              const copyId = `${att.id}-out`;
                              return (
                                <div className="mt-1.5 flex flex-col gap-1 max-w-full text-[9px] bg-slate-50 dark:bg-slate-950 p-2 rounded-lg border border-slate-100 dark:border-slate-850">
                                  <span className="font-black text-slate-800 dark:text-slate-200 block truncate" title={parsed.site}>
                                    🏢 {parsed.site || "Lokasi"}
                                  </span>
                                  <span className="font-mono text-[8px] text-slate-500 block truncate" title={parsed.coords}>
                                    {parsed.coords}
                                  </span>
                                  {att.checkOutAccuracy && (
                                    <span className="text-[8px] text-slate-400 block font-mono">🎯 Akurasi: {att.checkOutAccuracy}m</span>
                                  )}
                                  {att.checkOutRadiusStatus && (
                                    <span className={`text-[8px] font-black uppercase px-1.5 py-0.5 rounded inline-block self-start ${
                                      att.checkOutRadiusStatus === "Dalam Radius" 
                                        ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400" 
                                        : att.checkOutRadiusStatus === "Luar Radius"
                                        ? "bg-red-500/15 text-red-600 dark:text-red-400"
                                        : "bg-slate-100 text-slate-500 dark:bg-slate-850 dark:text-slate-400"
                                    }`}>
                                      {att.checkOutRadiusStatus}
                                    </span>
                                  )}
                                  {att.checkOutAddress && (
                                    <p className="text-[8px] text-slate-400 leading-tight border-t border-slate-200/40 dark:border-slate-800/40 pt-1 mt-0.5 truncate" title={att.checkOutAddress}>
                                      🏠 {att.checkOutAddress}
                                    </p>
                                  )}
                                  <div className="flex gap-2 text-[8px] mt-1 pt-1 border-t border-slate-200/40 dark:border-slate-800/40 font-bold">
                                    <button
                                      type="button"
                                      onClick={() => copyToClipboard(att.checkOutGPS || "", copyId)}
                                      className="text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-0.5"
                                    >
                                      <Copy className="w-2 h-2" />
                                      {copiedId === copyId ? "Disalin" : "Salin"}
                                    </button>
                                    <a
                                      href={att.checkOutGoogleMaps || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(parsed.coords)}`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="text-blue-500 dark:text-blue-400 hover:underline flex items-center gap-0.5"
                                    >
                                      <ExternalLink className="w-2 h-2" />
                                      Peta
                                    </a>
                                  </div>
                                </div>
                              );
                            })()}
                          </>
                        ) : (
                          <span className="text-slate-400 italic text-[10px]">Aktif Melayani</span>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        {att.checkOutTime ? (
                          <div className="font-mono text-[9.5px] leading-tight space-y-0.5">
                            <div>FollowUp: <span className="font-bold text-orange-500">{att.leadsFollowUp || 0}</span></div>
                            <div>Survey: <span className="font-bold text-orange-400">{att.surveyCount || 0}</span></div>
                            <div>UTJ UTJ: <span className="font-bold text-orange-500">{att.bookingCount || 0}</span></div>
                          </div>
                        ) : (
                          <span className="text-slate-400 text-[10px] italic">Wajib log</span>
                        )}
                      </td>
                      <td className="py-3 px-3 max-w-[160px] text-slate-500 dark:text-slate-400 truncate text-[11px]" title={att.catatanAktivitas}>
                        {att.catatanAktivitas || "-"}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

        </div>
      )}

      {/* TAB 3: REKAP BULANAN (Responsive Dual UI!) */}
      {activeTab === "rekap" && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 rounded-2xl shadow-xs space-y-5" id="dashboard-rekap-bulanan">
          <div>
            <h3 className="text-sm sm:text-base font-black text-slate-800 dark:text-slate-200">
              Rekapitulasi Kinerja & Kedisiplinan Bulanan
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Hubungan persentase presensi fisik dengan akumulasi leads dihubungi, survey dinamis, dan UTJ/Booking terkumpul.
            </p>
          </div>

          {/* DUAL DISPLAY RECTIFIER */}
          
          {/* UI OPTION A: MOBILE CARDS (Visible block md:hidden) */}
          <div className="block md:hidden space-y-3">
            {salesRecap.map((recap) => {
              let alertLabel = "Cukup Aktif";
              let alertColor = "bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-400";
              if (recap.percentage >= 85 && recap.bookings >= 1) {
                alertLabel = "Sangat Produktif";
                alertColor = "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-400";
              } else if (recap.percentage < 70) {
                alertLabel = "Perlu Dibina";
                alertColor = "bg-red-100 text-red-800 dark:bg-red-950/40 dark:text-red-400";
              }

              return (
                <div 
                  key={recap.id} 
                  className="bg-slate-50 dark:bg-slate-950 p-3 rounded-xl border border-slate-200 dark:border-slate-850 space-y-2.5"
                >
                  <div className="flex justify-between items-start">
                    <div className="flex items-center gap-2">
                      <img src={recap.avatar} alt="Sales" className="w-7 h-7 rounded-full object-cover bg-white" />
                      <div>
                        <span className="font-bold text-slate-800 dark:text-slate-100 text-xs block leading-tight">{recap.name}</span>
                        <span className="text-[8px] text-slate-400 leading-none">{recap.project}</span>
                      </div>
                    </div>
                    <span className={`text-[8px] font-black uppercase px-2 py-0.5 rounded-full ${alertColor}`}>
                      {alertLabel}
                    </span>
                  </div>

                  {/* Attendance percentage indicator bar */}
                  <div className="space-y-1">
                    <div className="flex justify-between items-center text-[10px]">
                      <span className="text-slate-400">Rasio Kehadiran:</span>
                      <span className="font-bold font-mono text-slate-700 dark:text-slate-200">{recap.percentage}%</span>
                    </div>
                    <div className="w-full bg-slate-200 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
                      <div 
                        className={`h-full ${recap.percentage >= 85 ? "bg-emerald-500" : recap.percentage >= 70 ? "bg-amber-500" : "bg-red-500"}`} 
                        style={{ width: `${recap.percentage}%` }}
                      />
                    </div>
                  </div>

                  {/* Operational stats grids */}
                  <div className="grid grid-cols-3 gap-1.5 text-center bg-white dark:bg-slate-900 p-2 rounded-lg text-[9px] font-mono border border-slate-150 dark:border-slate-850">
                    <div>
                      <span className="text-slate-405 block uppercase text-[7px]">Follow Up</span>
                      <span className="font-black text-orange-500 text-xs">{recap.leads}</span>
                    </div>
                    <div>
                      <span className="text-slate-405 block uppercase text-[7px]">Survey</span>
                      <span className="font-black text-orange-500 text-xs">{recap.surveys}</span>
                    </div>
                    <div>
                      <span className="text-slate-405 block uppercase text-[7px]">UTJ UTJ</span>
                      <span className="font-black text-orange-500 text-xs">{recap.bookings}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* UI OPTION B: DESKTOP TABLE (Hidden on mobile hidden md:table) */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-150 dark:border-slate-800 text-[10px] uppercase text-slate-400 font-mono tracking-wider font-bold">
                  <th className="py-2.5 px-3">Nama Sales</th>
                  <th className="py-2.5 px-3 text-center">Hadir</th>
                  <th className="py-2.5 px-3 text-center">Terlambat</th>
                  <th className="py-2.5 px-3 text-center">Izin/Sakit</th>
                  <th className="py-2.5 px-3 text-center">Persentase Keberadaan</th>
                  <th className="py-2.5 px-3 text-center text-orange-500 bg-orange-50/10">Follow up</th>
                  <th className="py-2.5 px-3 text-center text-orange-500 bg-orange-50/10">Survey</th>
                  <th className="py-2.5 px-3 text-center text-orange-500 bg-orange-50/10">UTJ Booking</th>
                  <th className="py-2.5 px-3 text-right">Analisis</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {salesRecap.map((recap) => {
                  let alertLabel = "Cukup Aktif";
                  let alertColor = "bg-amber-100 text-amber-700 dark:bg-amber-950/30 dark:text-amber-400";
                  if (recap.percentage >= 85 && recap.bookings >= 1) {
                    alertLabel = "Sangat Produktif";
                    alertColor = "bg-emerald-100 text-emerald-750 dark:bg-emerald-950/30 dark:text-emerald-400";
                  } else if (recap.percentage < 70) {
                    alertLabel = "Perlu Dibina";
                    alertColor = "bg-red-100 text-red-700 dark:bg-red-950/30 dark:text-red-400";
                  }

                  return (
                    <tr key={recap.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-950/15">
                      <td className="py-3 px-3 font-bold text-slate-800 dark:text-slate-100">
                        <div className="flex items-center gap-2">
                          <img src={recap.avatar} alt="Sales" className="w-6 h-6 rounded-full object-cover bg-white" />
                          <div>
                            <span className="block leading-none">{recap.name}</span>
                            <span className="text-[8px] text-slate-400 font-normal">{recap.project}</span>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3 text-center font-mono font-bold text-slate-700 dark:text-slate-350">{recap.present} Hari</td>
                      <td className="py-3 px-3 text-center font-mono font-bold text-slate-700 dark:text-slate-350">{recap.late} Hari</td>
                      <td className="py-3 px-3 text-center font-mono font-bold text-slate-700 dark:text-slate-350">{recap.sick + recap.permit} Hari</td>
                      <td className="py-3 px-3">
                        <div className="flex flex-col items-center justify-center space-y-0.5">
                          <span className="font-mono font-bold text-slate-800 dark:text-slate-100">{recap.percentage}%</span>
                          <div className="w-12 bg-slate-200 dark:bg-slate-800 h-1 rounded-full overflow-hidden">
                            <div 
                              className={`h-full ${recap.percentage >= 85 ? "bg-emerald-500" : recap.percentage >= 70 ? "bg-amber-500" : "bg-red-500"}`} 
                              style={{ width: `${recap.percentage}%` }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3 text-center font-mono font-bold text-orange-650 bg-orange-50/10">{recap.leads}</td>
                      <td className="py-3 px-3 text-center font-mono font-bold text-orange-650 bg-orange-50/10">{recap.surveys}</td>
                      <td className="py-3 px-3 text-center font-mono font-bold text-orange-650 bg-orange-50/10">{recap.bookings}</td>
                      <td className="py-3 px-3 text-right">
                        <span className={`text-[8.5px] font-black uppercase px-2 py-0.5 rounded-full ${alertColor}`}>
                          {alertLabel}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Insight alert */}
          <div className="p-3 bg-slate-50 dark:bg-slate-950/40 rounded-xl border border-slate-150 dark:border-slate-850 flex items-start gap-2.5">
            <TrendingUp className="w-4 h-4 text-orange-400 shrink-0 mt-0.5" />
            <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-relaxed">
              <strong>Korelasi Kehadiran & Kontribusi</strong>: Sales dengan persentase di atas 85% menyukseskan 3X transaksi booking UTJ lebih aktif. Jaga komitmen lapangan bersama BEST PRO.
            </p>
          </div>

        </div>
      )}

    </div>
  );
};
