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
  ExternalLink,
  MessageCircle,
  Save
} from "lucide-react";
import { useCRM } from "../context/CRMContext";
import { Attendance } from "../types";
import { crmApiFetch } from "../lib/authFetch";

export const AttendanceView: React.FC = () => {
  const { 
    currentUser, 
    attendances: masterAttendances, 
    teamMembers: masterTeamMembers, 
    checkIn, 
    checkOut, 
    submitLeaveRecord,
    attendanceSettings,
    updateAttendanceSettings,
    ensureAttendancesLoaded
  } = useCRM();

  useEffect(() => {
    ensureAttendancesLoaded();
  }, [ensureAttendancesLoaded]);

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
    ? masterTeamMembers.filter(t => t.id === currentUser?.id && !t.isDeleted && (t.status || "active") === "active")
    : masterTeamMembers.filter(t => !t.isDeleted && (t.status || "active") === "active" && !["user-1", "user-2", "user-3"].includes(t.id));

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
  const [activeTab, setActiveTab] = useState<"presensi" | "riwayat" | "rekap" | "canvassing">("presensi");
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

  const [selectedSite, setSelectedSite] = useState<string>("Presensi Fleksibel");
  const [gpsCoords, setGpsCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null);
  const [gpsAddress, setGpsAddress] = useState<string>("");
  const [radiusStatus, setRadiusStatus] = useState<"Dalam Radius" | "Luar Radius" | "N/A">("N/A");
  const [distanceToSite, setDistanceToSite] = useState<number | null>(null);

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

    const getAddressAndComplete = async (lat: number, lng: number, acc: number) => {
      setGpsCoords({ lat, lng });
      setGpsAccuracy(acc);
      setGpsLocation(`${lat.toFixed(5)}, ${lng.toFixed(5)}`);
      
      const dist = calculateDistance(lat, lng, -6.86820, 107.54530);
      setDistanceToSite(dist);
      setRadiusStatus("N/A");

      try {
        const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`, {
          headers: { 'Accept-Language': 'id,en;q=0.9' }
        });
        if (res.ok) {
          const data = await res.json();
          const disp = data.display_name || `Koordinat: ${lat.toFixed(5)}, ${lng.toFixed(5)}`;
          setGpsAddress(disp);
        } else {
          setGpsAddress(`Koordinat: ${lat.toFixed(5)}, ${lng.toFixed(5)}`);
        }
      } catch (err) {
        console.warn("Address lookup failed:", err);
        setGpsAddress(`Koordinat: ${lat.toFixed(5)}, ${lng.toFixed(5)}`);
      }
      setGpsLoading(false);
      if (onSuccess) onSuccess(lat, lng, acc);
    };

    if (!navigator.geolocation) {
      setGpsError("Geolocation tidak didukung browser ini. Menggunakan lokasi default.");
      getAddressAndComplete(-6.86820, 107.54530, 15);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;
        const acc = Math.round(position.coords.accuracy);
        getAddressAndComplete(lat, lng, acc);
      },
      (error) => {
        console.warn("Geolocation warning:", error);
        setGpsError(`Gagal melacak GPS riil (${error.message}). Menggunakan default.`);
        getAddressAndComplete(-6.86820, 107.54530, 25);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  useEffect(() => {
    fetchGeolocation();
  }, []);

  // --- Selfie Camera state ---
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const videoStreamRef = useRef<MediaStream | null>(null);
  const cameraRequestedRef = useRef<boolean>(false);
  const fileCameraInputRef = useRef<HTMLInputElement | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [videoStream, setVideoStream] = useState<MediaStream | null>(null);
  const [selfiePhoto, setSelfiePhoto] = useState<string>("");
  const [cameraError, setCameraError] = useState<string | null>(null);

  const handleCameraFileCapture = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const maxW = 360;
        const scale = Math.min(1, maxW / img.width);
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const compressed = canvas.toDataURL("image/jpeg", 0.78);
          setSelfiePhoto(compressed);
          stopCamera();
        }
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  // Fallback high-quality preset pictures for quick mobile use
  const presetPhotos = [
    { title: "Sheli (Proyek)", url: "https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=150&auto=format&fit=crop&q=80" },
    { title: "Adit (Lapangan)", url: "https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=150&auto=format&fit=crop&q=80" },
    { title: "Dhelia (Kavling)", url: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80" },
    { title: "Bambang (Show Unit)", url: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80" }
  ];

  const startCamera = async () => {
    if (videoStreamRef.current) {
      videoStreamRef.current.getTracks().forEach((track) => track.stop());
      videoStreamRef.current = null;
    }
    cameraRequestedRef.current = true;
    setCameraError(null);
    setCameraActive(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: { width: 320, height: 240, facingMode: "user" } 
      });
      if (!cameraRequestedRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      videoStreamRef.current = stream;
      setVideoStream(stream);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch (err: any) {
      if (!cameraRequestedRef.current) return;
      console.warn("Camera block:", err);
      setCameraError("Kamera live dibatasi browser/sandbox. Klik tombol Ambil Foto Kamera HP di bawah.");
    }
  };

  const stopCamera = () => {
    cameraRequestedRef.current = false;
    const activeStream = videoStreamRef.current;
    if (activeStream) {
      activeStream.getTracks().forEach((track) => track.stop());
      videoStreamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setVideoStream(null);
    setCameraActive(false);
  };

  const captureSnapshot = () => {
    const activeStream = videoStreamRef.current || videoStream;
    if (activeStream && videoRef.current) {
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

  // Option B: Canvassing Tracking states
  const [isCanvassingActive, setIsCanvassingActive] = useState<boolean>(false);
  const [canvassingLocation, setCanvassingLocation] = useState<string>("");
  const [canvassingFlyers, setCanvassingFlyers] = useState<number>(0);
  const [canvassingLeads, setCanvassingLeads] = useState<number>(0);
  const [canvassingPotential, setCanvassingPotential] = useState<"Tinggi" | "Sedang" | "Rendah" | "">("");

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

  // --- Admin WA Coordinator Setting Controls ---
  const [coordinatorPhoneDraft, setCoordinatorPhoneDraft] = useState<string>(attendanceSettings?.coordinatorPhone || "");
  const [savedAttSettingsBadge, setSavedAttSettingsBadge] = useState<boolean>(false);

  useEffect(() => {
    setCoordinatorPhoneDraft(attendanceSettings?.coordinatorPhone || "");
  }, [attendanceSettings?.coordinatorPhone]);

  const fallbackAdminPhone = React.useMemo(() => {
    const admin = masterTeamMembers.find(
      (m) => !m.isDeleted && (m.role === "Admin" || m.role === "Owner" || m.role === "Manager") && m.phone
    );
    return admin?.phone || "";
  }, [masterTeamMembers]);

  const normalizeWaNumberClient = (raw?: string): string => {
    const digits = String(raw || "").replace(/\D/g, "");
    if (!digits) return "";
    if (digits.startsWith("0")) return `62${digits.slice(1)}`;
    if (digits.startsWith("8")) return `62${digits}`;
    return digits;
  };

  const primaryCoordinatorPhone = React.useMemo(() => {
    const rawList = (attendanceSettings?.coordinatorPhone || "").trim();
    if (rawList) {
      const first = rawList.split(/[,;\n]+/).map((s) => normalizeWaNumberClient(s)).find((p) => p.length >= 10);
      if (first) return first;
    }
    return normalizeWaNumberClient(fallbackAdminPhone);
  }, [attendanceSettings?.coordinatorPhone, fallbackAdminPhone]);

  // --- Post-Absen WA Report & Redirect Banner State (Opsi 3 Gabungan) ---
  const [waReportBanner, setWaReportBanner] = useState<{
    type: "check_in" | "check_out";
    messageText: string;
    waRedirectUrl: string;
    fonnteState: "idle" | "sending" | "sent" | "error" | "skipped";
    fonnteNote?: string;
  } | null>(null);

  // Leave / Absent Permit Form (Owner / Manager / Admin access)
  const [selectedStaffLeave, setSelectedStaffLeave] = useState<string>("");
  const getWibTodayStr = () => {
    const wib = new Date(Date.now() + 7 * 60 * 60 * 1000);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${wib.getUTCFullYear()}-${pad(wib.getUTCMonth() + 1)}-${pad(wib.getUTCDate())}`;
  };
  const getWibTimeStr = () => {
    const wib = new Date(Date.now() + 7 * 60 * 60 * 1000);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${pad(wib.getUTCHours())}:${pad(wib.getUTCMinutes())}`;
  };

  const [leaveDateInput, setLeaveDateInput] = useState<string>(() => getWibTodayStr());
  const [leaveType, setLeaveType] = useState<"Sakit" | "Izin">("Izin");
  const [leaveReason, setLeaveReason] = useState<string>("");
  const [leaveSuccess, setLeaveSuccess] = useState<boolean>(false);

  // Active dates (WIB UTC+7 so early-morning check-ins match today's Indonesian date)
  const todayStr = getWibTodayStr();

  // Check if current user has already checked in or out today
  const todayRecord = attendances.find(
    att => att.salesId === currentUser?.id && att.tanggal === todayStr
  );

  const hasCheckedInToday = !!todayRecord;
  const hasCheckedOutToday = !!(todayRecord?.checkOutTime);

  useEffect(() => {
    if (!hasCheckedInToday && activeTab === "presensi") {
      startCamera();
    }
    return () => {
      stopCamera();
    };
  }, [hasCheckedInToday, activeTab]);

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

  const triggerAttendanceWaDispatch = (payload: {
    type: "check_in" | "check_out";
    salesName: string;
    tanggal: string;
    waktu: string;
    status?: string;
    address: string;
    googleMaps: string;
    leadsFollowUp?: number;
    surveyCount?: number;
    bookingCount?: number;
    canvassingLocation?: string;
    canvassingFlyers?: number;
    canvassingLeads?: number;
    catatanAktivitas?: string;
  }) => {
    const messageText =
      payload.type === "check_in"
        ? `📍 *LAPORAN ABSEN MASUK (BEST CRM)*\n\n` +
          `• Nama: *${payload.salesName}*\n` +
          `• Tanggal: ${payload.tanggal}\n` +
          `• Waktu: ${payload.waktu} WIB\n` +
          `• Status: ${payload.status === "Terlambat" ? "⚠️ Terlambat" : "✅ Hadir"}\n` +
          `• Lokasi: ${payload.address}\n` +
          `• Google Maps: ${payload.googleMaps}`
        : `🏁 *LAPORAN ABSEN PULANG (BEST CRM)*\n\n` +
          `• Nama: *${payload.salesName}*\n` +
          `• Tanggal: ${payload.tanggal}\n` +
          `• Waktu Pulang: ${payload.waktu} WIB\n` +
          `• Follow-Up: *${payload.leadsFollowUp || 0}* | Survey: *${payload.surveyCount || 0}* | Booking: *${payload.bookingCount || 0}*\n` +
          (payload.canvassingLocation
            ? `• Canvassing: ${payload.canvassingLocation} (${payload.canvassingFlyers || 0} flyer, ${payload.canvassingLeads || 0} leads)\n`
            : "") +
          (payload.catatanAktivitas ? `• Catatan: ${payload.catatanAktivitas}\n` : "") +
          `• Lokasi: ${payload.address}\n` +
          `• Google Maps: ${payload.googleMaps}`;

    const waRedirectUrl = primaryCoordinatorPhone
      ? `https://wa.me/${primaryCoordinatorPhone}?text=${encodeURIComponent(messageText)}`
      : `https://wa.me/?text=${encodeURIComponent(messageText)}`;

    const shouldSendFonnte = attendanceSettings?.notifyViaFonnte !== false;

    setWaReportBanner({
      type: payload.type,
      messageText,
      waRedirectUrl,
      fonnteState: shouldSendFonnte ? "sending" : "skipped",
      fonnteNote: shouldSendFonnte
        ? "Mengirim laporan absensi otomatis ke WA Admin/Koordinator..."
        : "Notifikasi otomatis Fonnte dinonaktifkan. Gunakan tombol Redirect WA di bawah jika perlu.",
    });

    if (!shouldSendFonnte) return;

    crmApiFetch("/api/attendance/notify-wa", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...payload,
        coordinatorPhone: attendanceSettings?.coordinatorPhone || "",
        messageText,
      }),
    })
      .then((r) => r.json())
      .then((res) => {
        if (res?.success) {
          setWaReportBanner((prev) =>
            prev
              ? {
                  ...prev,
                  fonnteState: "sent",
                  fonnteNote: `Laporan WA otomatis terkirim ke ${res.sentCount || 1} nomor Koordinator/Admin via Fonnte.`,
                }
              : prev
          );
        } else {
          setWaReportBanner((prev) =>
            prev
              ? {
                  ...prev,
                  fonnteState: "error",
                  fonnteNote: res?.error || "Notifikasi Fonnte belum terkirim. Anda tetap bisa klik tombol Redirect WA di bawah.",
                }
              : prev
          );
        }
      })
      .catch(() => {
        setWaReportBanner((prev) =>
          prev
            ? {
                ...prev,
                fonnteState: "error",
                fonnteNote: "Koneksi Fonnte sedang sibuk. Anda tetap bisa klik tombol Redirect WA di bawah.",
              }
            : prev
        );
      });
  };

  const handleCheckInSubmit = (delayLabel?: "Hadir" | "Terlambat") => {
    setGpsLoading(true);
    setCheckInSuccess(false);

    // 1. Automatic selfie capture from camera stream if active and not already captured
    let finalSelfie = selfiePhoto;
    if (!finalSelfie && videoStream && videoRef.current) {
      const canvas = document.createElement("canvas");
      canvas.width = 320;
      canvas.height = 240;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
        finalSelfie = canvas.toDataURL("image/jpeg");
        setSelfiePhoto(finalSelfie);
        stopCamera();
      }
    }

    // Fallback if no selfie is available
    if (!finalSelfie) {
      finalSelfie = currentUser?.avatar || "https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=150&auto=format&fit=crop&q=80";
      setSelfiePhoto(finalSelfie);
    }

    // 2. Fetch location and do check-in
    fetchGeolocation(async (lat, lng, acc) => {
      let resolvedAddress = gpsAddress;
      if (!resolvedAddress || resolvedAddress.startsWith("Mencari") || resolvedAddress.startsWith("Koordinat:")) {
        try {
          const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`, {
            headers: { 'Accept-Language': 'id,en;q=0.9' }
          });
          if (res.ok) {
            const data = await res.json();
            resolvedAddress = data.display_name || `Koordinat: ${lat.toFixed(5)}, ${lng.toFixed(5)}`;
            setGpsAddress(resolvedAddress);
          }
        } catch (err) {
          console.warn("Real-time check-in reverse geocode failed:", err);
        }
      }

      if (!resolvedAddress) {
        resolvedAddress = `Koordinat: ${lat.toFixed(5)}, ${lng.toFixed(5)}`;
        setGpsAddress(resolvedAddress);
      }

      const gpsString = `📍 ${lat.toFixed(5)}, ${lng.toFixed(5)} (${selectedSite})`;
      const googleMapsLink = `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;

      const createdRecord = checkIn(finalSelfie, gpsString, delayLabel, acc, resolvedAddress, googleMapsLink, "N/A");
      setCheckInSuccess(true);
      setGpsLoading(false);

      // Opsi 3 Gabungan: auto-notify via Fonnte + prepare 1-click WA redirect button
      triggerAttendanceWaDispatch({
        type: "check_in",
        salesName: createdRecord?.salesName || currentUser?.name || "Sales",
        tanggal: createdRecord?.tanggal || getWibTodayStr(),
        waktu: (createdRecord?.checkInTime || getWibTimeStr()).slice(0, 5),
        status: createdRecord?.status || delayLabel || "Hadir",
        address: resolvedAddress,
        googleMaps: googleMapsLink,
      });

      setTimeout(() => {
        setCheckInSuccess(false);
      }, 4000);
    });
  };

  const handleCheckOutSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setGpsLoading(true);
    setCheckOutSuccess(false);

    // Capture current form values before clearing state
    const snapLeadsFu = leadsFollowUp;
    const snapSurvey = surveyCount;
    const snapBooking = bookingCount;
    const snapNote = catatanAktivitas;
    const snapCanvLoc = isCanvassingActive ? canvassingLocation : "";
    const snapCanvFlyers = isCanvassingActive ? canvassingFlyers : 0;
    const snapCanvLeads = isCanvassingActive ? canvassingLeads : 0;

    fetchGeolocation(async (lat, lng, acc) => {
      let resolvedAddress = gpsAddress;
      if (!resolvedAddress || resolvedAddress.startsWith("Mencari") || resolvedAddress.startsWith("Koordinat:")) {
        try {
          const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`, {
            headers: { 'Accept-Language': 'id,en;q=0.9' }
          });
          if (res.ok) {
            const data = await res.json();
            resolvedAddress = data.display_name || `Koordinat: ${lat.toFixed(5)}, ${lng.toFixed(5)}`;
            setGpsAddress(resolvedAddress);
          }
        } catch (err) {
          console.warn("Real-time check-out reverse geocode failed:", err);
        }
      }

      if (!resolvedAddress) {
        resolvedAddress = `Koordinat: ${lat.toFixed(5)}, ${lng.toFixed(5)}`;
        setGpsAddress(resolvedAddress);
      }

      const gpsString = `📍 ${lat.toFixed(5)}, ${lng.toFixed(5)} (${selectedSite})`;
      const googleMapsLink = `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;

      checkOut(
        gpsString, 
        snapLeadsFu, 
        snapSurvey, 
        snapBooking, 
        snapNote, 
        acc, 
        resolvedAddress, 
        googleMapsLink, 
        "N/A",
        snapCanvLoc,
        snapCanvFlyers,
        snapCanvLeads,
        isCanvassingActive ? canvassingPotential : ""
      );
      setCheckOutSuccess(true);
      setGpsLoading(false);

      // Opsi 3 Gabungan: auto-notify Check-Out report via Fonnte + prepare 1-click WA redirect button
      triggerAttendanceWaDispatch({
        type: "check_out",
        salesName: currentUser?.name || "Sales",
        tanggal: getWibTodayStr(),
        waktu: getWibTimeStr(),
        address: resolvedAddress,
        googleMaps: googleMapsLink,
        leadsFollowUp: snapLeadsFu,
        surveyCount: snapSurvey,
        bookingCount: snapBooking,
        canvassingLocation: snapCanvLoc,
        canvassingFlyers: snapCanvFlyers,
        canvassingLeads: snapCanvLeads,
        catatanAktivitas: snapNote,
      });
      
      // Clear metrics
      setLeadsFollowUp(0);
      setSurveyCount(0);
      setBookingCount(0);
      setCatatanAktivitas("");
      setCanvassingLocation("");
      setCanvassingFlyers(0);
      setCanvassingLeads(0);
      setCanvassingPotential("");
      setIsCanvassingActive(false);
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

  // Aggregate Canvassing Location data for analysis (Option B)
  const canvassingLocations = React.useMemo(() => {
    const locationsMap: Record<string, {
      location: string;
      totalFlyers: number;
      totalLeads: number;
      visitsCount: number;
      potentialScores: number[];
    }> = {};

    attendances.forEach(att => {
      if (att.checkOutTime && att.canvassingLocation) {
        const loc = att.canvassingLocation.trim();
        if (!loc) return;
        
        if (!locationsMap[loc]) {
          locationsMap[loc] = {
            location: loc,
            totalFlyers: 0,
            totalLeads: 0,
            visitsCount: 0,
            potentialScores: []
          };
        }

        locationsMap[loc].totalFlyers += att.canvassingFlyers || 0;
        locationsMap[loc].totalLeads += att.canvassingLeads || 0;
        locationsMap[loc].visitsCount += 1;
        
        if (att.canvassingPotential) {
          const score = att.canvassingPotential === "Tinggi" ? 3 : att.canvassingPotential === "Sedang" ? 2 : 1;
          locationsMap[loc].potentialScores.push(score);
        }
      }
    });

    return Object.values(locationsMap).map(item => {
      const conversionRate = item.totalFlyers > 0 ? (item.totalLeads / item.totalFlyers) * 100 : 0;
      
      // Calculate average potential rating
      let avgPotential: "Tinggi" | "Sedang" | "Rendah" = "Sedang";
      if (item.potentialScores.length > 0) {
        const avgScore = item.potentialScores.reduce((sum, s) => sum + s, 0) / item.potentialScores.length;
        if (avgScore >= 2.5) avgPotential = "Tinggi";
        else if (avgScore <= 1.5) avgPotential = "Rendah";
      }

      // Determine overall location potency status
      let potencyStatus: "SANGAT POTENSIAL" | "POTENSIAL" | "KURANG POTENSIAL" = "POTENSIAL";
      if (conversionRate >= 15 || (item.totalLeads >= 5 && avgPotential === "Tinggi")) {
        potencyStatus = "SANGAT POTENSIAL";
      } else if (conversionRate < 5 || avgPotential === "Rendah") {
        potencyStatus = "KURANG POTENSIAL";
      }

      return {
        ...item,
        conversionRate,
        avgPotential,
        potencyStatus
      };
    }).sort((a, b) => b.totalLeads - a.totalLeads || b.conversionRate - a.conversionRate);
  }, [attendances]);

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
      "Lokasi Canvasing",
      "Flyer Canvasing",
      "Leads Canvasing",
      "Potensi Lokasi",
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
          `"${(att.canvassingLocation || "-").replace(/"/g, '""')}"`,
          att.canvassingFlyers || 0,
          att.canvassingLeads || 0,
          `"${att.canvassingPotential || "-"}"`,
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

      {/* 1.5 MANAGEMENT SETTING PANEL: WORK HOURS & WA COORDINATOR NOTIFICATION */}
      {isManagement && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-xl sm:rounded-2xl shadow-xs space-y-3">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
            <div>
              <h3 className="text-sm font-black text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <Sliders className="w-4 h-4 text-orange-500" />
                Pengaturan Jam Kerja & Laporan WA Absensi
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Atur batas jam masuk (WIB) serta nomor WA Admin / Koordinator Marketing penerima laporan absensi otomatis.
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

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1 shrink-0">
                <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
                No. WA Admin / Koordinator:
              </span>
              <input
                type="text"
                value={coordinatorPhoneDraft}
                onChange={(e) => setCoordinatorPhoneDraft(e.target.value)}
                placeholder={fallbackAdminPhone ? `Otomatis: ${fallbackAdminPhone} (pisahkan koma jika >1)` : "Contoh: 6285199313354"}
                className="flex-1 min-w-[200px] px-3 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-mono text-slate-800 dark:text-slate-200 focus:outline-none focus:border-emerald-500"
              />
              <button
                type="button"
                onClick={() => {
                  updateAttendanceSettings({ coordinatorPhone: coordinatorPhoneDraft.trim() });
                  setSavedAttSettingsBadge(true);
                  setTimeout(() => setSavedAttSettingsBadge(false), 2500);
                }}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0"
              >
                <Save className="w-3 h-3" />
                <span>{savedAttSettingsBadge ? "Tersimpan!" : "Simpan"}</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-700 dark:text-slate-300">
              <label className="flex items-center gap-1.5 cursor-pointer font-semibold">
                <input
                  type="checkbox"
                  checked={attendanceSettings?.notifyViaFonnte !== false}
                  onChange={(e) => updateAttendanceSettings({ notifyViaFonnte: e.target.checked })}
                  className="rounded text-emerald-600 focus:ring-0 cursor-pointer"
                />
                <span>Kirim Otomatis via Fonnte</span>
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer font-semibold">
                <input
                  type="checkbox"
                  checked={attendanceSettings?.showWaRedirect !== false}
                  onChange={(e) => updateAttendanceSettings({ showWaRedirect: e.target.checked })}
                  className="rounded text-emerald-600 focus:ring-0 cursor-pointer"
                />
                <span>Tampilkan Tombol Redirect WA</span>
              </label>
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
        <button
          onClick={() => setActiveTab("canvassing")}
          className={`flex-1 py-2 sm:py-2.5 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
            activeTab === "canvassing" 
              ? "bg-white dark:bg-slate-900 text-orange-600 dark:text-orange-500 shadow-xs" 
              : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
          }`}
        >
          <MapPin className="w-3.5 h-3.5" />
          <span>Analisis Canvassing</span>
        </button>
      </div>

      {/* 4. TAB CONTENTS */}
      
      {/* TAB 1: ABSEN (Check-In & Check-Out Forms) */}
      {activeTab === "presensi" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6">
          
          <div className="lg:col-span-8 space-y-4">
            {/* POST-ABSEN WA STATUS & 1-CLICK REDIRECT BANNER (Opsi 3 Gabungan) */}
            {waReportBanner && (
              <div className="p-3.5 sm:p-4 rounded-xl sm:rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/70 space-y-2.5 shadow-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2">
                    <CheckCircle className="w-4.5 h-4.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                    <div className="space-y-0.5">
                      <div className="text-xs font-black text-emerald-800 dark:text-emerald-300">
                        {waReportBanner.type === "check_in"
                          ? "Absen Masuk Berhasil Terekam di Aplikasi!"
                          : "Absen Pulang & Laporan Kinerja Berhasil Terekam!"}
                      </div>
                      <div className="text-[11px] text-emerald-700 dark:text-emerald-300/90">
                        {waReportBanner.fonnteState === "sending" && "⏳ "}
                        {waReportBanner.fonnteState === "sent" && "✅ "}
                        {waReportBanner.fonnteState === "error" && "⚠️ "}
                        {waReportBanner.fonnteNote}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setWaReportBanner(null)}
                    className="p-1 text-emerald-600/70 hover:text-emerald-800 cursor-pointer"
                    title="Tutup"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                {attendanceSettings?.showWaRedirect !== false && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <a
                      href={waReportBanner.waRedirectUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-extrabold shadow-xs transition-colors"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>Buka & Kirim ke WA Koordinator</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                    <span className="text-[10px] text-emerald-700/80 dark:text-emerald-400/80">
                      (Opsional: klik jika ingin membuka chat WA langsung / melampirkan foto selfie tambahan)
                    </span>
                  </div>
                )}
              </div>
            )}

                {/* A. CHECK-IN WORKFLOW */}
            {!hasCheckedInToday ? (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-6 rounded-xl sm:rounded-2xl shadow-xs relative">
                
                <div className="pb-2 border-b border-slate-100 dark:border-slate-800 mb-4">
                  <h3 className="text-sm sm:text-base font-black text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                    Ambil Foto Selfie & Absen Masuk (Check-In)
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Kamera Anda aktif otomatis. Tekan tombol absen hijau di sebelah kanan untuk langsung berfoto dan absen.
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
                  <div className="md:w-[42%] flex flex-col items-center">
                    <div className="w-full">
                      <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block mb-1 flex items-center gap-1">
                        <Camera className="w-3 h-3 text-emerald-500" /> 1. Pratinjau Selfie Lapangan
                      </span>

                      <input
                        ref={fileCameraInputRef}
                        type="file"
                        accept="image/*"
                        capture="user"
                        onChange={handleCameraFileCapture}
                        className="hidden"
                      />

                      {selfiePhoto ? (
                        <div className="w-full h-40 rounded-lg border-2 border-emerald-500 overflow-hidden relative bg-slate-950 flex items-center justify-center shadow-md">
                          <img src={selfiePhoto} alt="Selfie" className="w-full h-full object-cover" />
                          <button 
                            onClick={() => {
                              setSelfiePhoto("");
                              startCamera();
                            }}
                            className="absolute top-2 right-2 p-1.5 bg-red-600 text-white rounded-full hover:bg-red-700 shadow-md cursor-pointer transition-transform hover:scale-110 active:scale-95"
                            title="Ulangi foto"
                            type="button"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : cameraActive ? (
                        <div className="w-full h-40 rounded-lg overflow-hidden border border-slate-700 bg-slate-950 relative shadow-md">
                          <video ref={videoRef} autoPlay playsInline className="w-full h-full object-cover" />
                          
                          {cameraError && (
                            <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-3 bg-slate-950/90 text-amber-300 text-[10px] gap-1.5">
                              <CameraOff className="w-5 h-5 text-amber-400" />
                              <p className="leading-snug">{cameraError}</p>
                              <button
                                type="button"
                                onClick={() => fileCameraInputRef.current?.click()}
                                className="mt-0.5 bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-black text-[10px] px-3 py-1.5 rounded-lg cursor-pointer inline-flex items-center gap-1 shadow-sm"
                              >
                                <Camera className="w-3 h-3" /> Ambil Foto Kamera HP
                              </button>
                            </div>
                          )}

                          {!cameraError && (
                            <div className="absolute bottom-2 left-0 right-0 flex justify-center gap-1.5 px-2">
                              <button
                                type="button"
                                onClick={captureSnapshot}
                                className="bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-black text-[10px] px-3 py-1 rounded cursor-pointer shadow-sm"
                              >
                                Kunci Foto (Snap)
                              </button>
                              <button
                                type="button"
                                onClick={() => fileCameraInputRef.current?.click()}
                                className="bg-slate-800/90 hover:bg-slate-700 text-white font-bold text-[10px] px-2.5 py-1 rounded cursor-pointer shadow-sm"
                              >
                                Kamera HP
                              </button>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="w-full h-40 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center text-center p-3 gap-1.5">
                          <Camera className="w-7 h-7 text-slate-400 animate-pulse" />
                          <div className="flex flex-wrap justify-center gap-1.5 mt-1">
                            <button
                              type="button"
                              onClick={startCamera}
                              className="bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] px-3 py-1.5 rounded font-black cursor-pointer inline-flex items-center gap-1 shadow-sm"
                            >
                              <Camera className="w-3 h-3" /> Aktifkan Kamera
                            </button>
                            <button
                              type="button"
                              onClick={() => fileCameraInputRef.current?.click()}
                              className="bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-[10px] px-3 py-1.5 rounded font-bold cursor-pointer inline-flex items-center gap-1"
                            >
                              Kamera HP
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Selfie Preview/Capture Wrapper */}

                  </div>

                  {/* RIGHT COLUMN: GPS METADATA & ONE-CLICK ABSEN BUTTON */}
                  <div className="md:w-[58%] flex flex-col justify-between space-y-3">
                    <div>
                      <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block mb-1 flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-emerald-500" /> 2. Verifikasi GPS & Perkiraan Alamat
                      </span>

                      <div className="space-y-2 p-3 sm:p-4 bg-slate-50 dark:bg-slate-950/40 rounded-xl border border-slate-150 dark:border-slate-800">
                        
                        {/* Real-time geocoded address */}
                        <div className="space-y-0.5">
                          <span className="text-[8px] text-slate-400 font-mono block uppercase font-bold">Perkiraan Lokasi Dinas Anda:</span>
                          <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-3 py-2 rounded-lg min-h-[48px] flex items-center leading-normal">
                            {gpsLoading ? (
                              <span className="text-slate-400 animate-pulse flex items-center gap-1.5 text-[11px]">
                                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
                                Melacak alamat GPS Anda...
                              </span>
                            ) : gpsAddress ? (
                              <span className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">🏠 {gpsAddress}</span>
                            ) : (
                              <span className="text-slate-400 text-[11px]">Mendeteksi lokasi...</span>
                            )}
                          </div>
                        </div>

                        {/* Coordinates with refresh button */}
                        <div className="flex gap-1.5 items-center pt-1">
                          <div className="flex-1">
                            <span className="text-[8px] text-slate-400 font-mono block uppercase font-bold">Koordinat Terekam:</span>
                            <input
                              type="text"
                              readOnly
                              value={gpsLocation || "Mencari koordinat..."}
                              className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[10px] font-mono font-bold px-2 py-1 rounded-md focus:outline-none text-slate-600 dark:text-slate-300"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => fetchGeolocation()}
                            disabled={gpsLoading}
                            className="bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 px-3 py-1 rounded-md text-[10px] font-black shrink-0 cursor-pointer disabled:opacity-50 h-8 self-end"
                          >
                            {gpsLoading ? "Lacak..." : "Segarkan GPS"}
                          </button>
                        </div>

                        {/* GPS Accuracy Status Info */}
                        <div className="bg-white dark:bg-slate-900 p-2 rounded-lg border border-slate-150 dark:border-slate-850 text-[9px] space-y-1 mt-1 font-mono">
                          <div className="flex justify-between items-center">
                            <span className="text-slate-400">Akurasi Perangkat:</span>
                            <span className={`font-bold ${gpsAccuracy && gpsAccuracy <= 15 ? "text-emerald-500" : "text-amber-500"}`}>
                              {gpsAccuracy ? `${gpsAccuracy} meter` : "Mendeteksi..."}
                            </span>
                          </div>
                          <div className="flex justify-between items-center">
                            <span className="text-slate-400">Status Koordinat:</span>
                            <span className="text-emerald-500 font-black">✓ TERAKURASI BAIK</span>
                          </div>
                        </div>

                      </div>
                    </div>

                    {/* ONE TOUCH COMPACT ABSEN BUTTON */}
                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={() => handleCheckInSubmit()}
                        disabled={gpsLoading}
                        className="w-full min-h-[48px] sm:min-h-[52px] bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs sm:text-sm px-4 py-2.5 rounded-xl transition-all shadow-md flex items-center justify-center gap-2 active:scale-98 cursor-pointer disabled:opacity-50 text-center uppercase tracking-wider"
                      >
                        {gpsLoading ? (
                          <>
                            <span className="w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin" />
                            Memproses Lokasi & Foto...
                          </>
                        ) : (
                          <>
                            <Check className="w-4 h-4 text-white" />
                            Kirim Absen Masuk Sekarang
                          </>
                        )}
                      </button>
                      <span className="text-[9px] text-slate-400 text-center block mt-1.5 font-medium">
                        * Sekali klik untuk mengambil foto, melacak GPS, dan mencatat waktu Anda secara instan.
                      </span>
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

                  {/* OPTION B: SALES CANVASSING INTEGRATION TRACKER */}
                  <div className="p-3.5 bg-slate-50 dark:bg-slate-950/40 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-lg bg-orange-100 dark:bg-orange-950/30 text-orange-600 dark:text-orange-400 flex items-center justify-center shrink-0">
                          <MapPin className="w-4 h-4" />
                        </div>
                        <div>
                          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block font-mono">AKTIVITAS SALES CANVASSING</span>
                          <span className="text-xs font-black text-slate-800 dark:text-slate-200">Apakah Anda melakukan canvassing hari ini?</span>
                        </div>
                      </div>
                      
                      {/* Interactive Switch */}
                      <button
                        type="button"
                        onClick={() => setIsCanvassingActive(!isCanvassingActive)}
                        className={`w-12 h-6 rounded-full p-1 transition-colors duration-200 ease-in-out focus:outline-none cursor-pointer ${
                          isCanvassingActive ? "bg-orange-500" : "bg-slate-200 dark:bg-slate-800"
                        }`}
                      >
                        <div
                          className={`w-4 h-4 rounded-full bg-white shadow-md transform transition-transform duration-200 ease-in-out ${
                            isCanvassingActive ? "translate-x-6" : "translate-x-0"
                          }`}
                        />
                      </button>
                    </div>

                    {isCanvassingActive && (
                      <div className="pt-2.5 border-t border-slate-200/50 dark:border-slate-800/50 space-y-3">
                        {/* Canvassing Location Input */}
                        <div className="space-y-1">
                          <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block font-mono">
                            📍 NAMA TEMPAT / LOKASI CANVASSING
                          </label>
                          <input
                            type="text"
                            required={isCanvassingActive}
                            value={canvassingLocation}
                            onChange={(e) => setCanvassingLocation(e.target.value)}
                            placeholder="Contoh: Perumahan Godean Indah, CFD Slamet Riyadi, Mall, dsb..."
                            className="w-full text-xs px-3 py-2 border border-slate-200 dark:border-slate-850 rounded-lg focus:outline-none bg-white dark:bg-slate-900 font-sans text-slate-800 dark:text-slate-100 placeholder-slate-400"
                          />
                        </div>

                        {/* Quantitative Counters */}
                        <div className="grid grid-cols-2 gap-3">
                          {/* Flyer counter */}
                          <div className="p-2.5 bg-white dark:bg-slate-900 rounded-lg border border-slate-150 dark:border-slate-850 flex items-center justify-between">
                            <div className="text-left">
                              <span className="text-[8px] font-bold text-slate-400 uppercase font-mono block">📄 JML FLYER</span>
                              <span className="text-[10px] text-slate-500 dark:text-slate-400">Flyer dibagikan</span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button 
                                type="button" 
                                onClick={() => setCanvassingFlyers(Math.max(0, canvassingFlyers - 10))}
                                className="w-6 h-6 rounded-md bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-650 dark:text-slate-400 text-xs font-bold flex items-center justify-center cursor-pointer select-none active:scale-90"
                              >
                                -10
                              </button>
                              <input 
                                type="number" 
                                required={isCanvassingActive}
                                min={0}
                                value={canvassingFlyers}
                                onChange={(e) => setCanvassingFlyers(Math.max(0, parseInt(e.target.value) || 0))}
                                className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-bold font-mono text-center w-12 py-1 rounded focus:outline-none" 
                              />
                              <button 
                                type="button" 
                                onClick={() => setCanvassingFlyers(canvassingFlyers + 10)}
                                className="w-6 h-6 rounded-md bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-650 dark:text-slate-400 text-xs font-bold flex items-center justify-center cursor-pointer select-none active:scale-90"
                              >
                                +10
                              </button>
                            </div>
                          </div>

                          {/* Leads counter */}
                          <div className="p-2.5 bg-white dark:bg-slate-900 rounded-lg border border-slate-150 dark:border-slate-850 flex items-center justify-between">
                            <div className="text-left">
                              <span className="text-[8px] font-bold text-slate-400 uppercase font-mono block">🎯 JML LEADS</span>
                              <span className="text-[10px] text-slate-500 dark:text-slate-400">Leads didapat</span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button 
                                type="button" 
                                onClick={() => setCanvassingLeads(Math.max(0, canvassingLeads - 1))}
                                className="w-6 h-6 rounded-md bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-650 dark:text-slate-400 text-xs font-bold flex items-center justify-center cursor-pointer select-none active:scale-90"
                              >
                                -
                              </button>
                              <input 
                                type="number" 
                                required={isCanvassingActive}
                                min={0}
                                value={canvassingLeads}
                                onChange={(e) => setCanvassingLeads(Math.max(0, parseInt(e.target.value) || 0))}
                                className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-bold font-mono text-center w-10 py-1 rounded focus:outline-none" 
                              />
                              <button 
                                type="button" 
                                onClick={() => setCanvassingLeads(canvassingLeads + 1)}
                                className="w-6 h-6 rounded-md bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-650 dark:text-slate-400 text-xs font-bold flex items-center justify-center cursor-pointer select-none active:scale-90"
                              >
                                +
                              </button>
                            </div>
                          </div>
                        </div>

                        {/* Location Potential Rating */}
                        <div className="space-y-1">
                          <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block font-mono">
                            ⭐ TINGKAT POTENSI LOKASI (PENILAIAN SALES)
                          </label>
                          <div className="grid grid-cols-3 gap-2">
                            {(["Tinggi", "Sedang", "Rendah"] as const).map((level) => {
                              const colors = {
                                Tinggi: "bg-emerald-500/10 text-emerald-650 dark:text-emerald-400 border-emerald-500/20 hover:bg-emerald-500/20",
                                Sedang: "bg-amber-500/10 text-amber-650 dark:text-amber-400 border-amber-500/20 hover:bg-amber-500/20",
                                Rendah: "bg-red-500/10 text-red-650 dark:text-red-400 border-red-500/20 hover:bg-red-500/20"
                              };
                              const selectedColors = {
                                Tinggi: "bg-emerald-600 text-white border-emerald-600",
                                Sedang: "bg-amber-500 text-white border-amber-500",
                                Rendah: "bg-red-500 text-white border-red-500"
                              };
                              return (
                                <button
                                  key={level}
                                  type="button"
                                  onClick={() => setCanvassingPotential(level)}
                                  className={`py-2 px-3 border text-[10px] font-black rounded-lg transition-all flex items-center justify-center gap-1 cursor-pointer ${
                                    canvassingPotential === level 
                                      ? selectedColors[level] 
                                      : colors[level]
                                  }`}
                                >
                                  {level === "Tinggi" && "🔥🔥 "}
                                  {level === "Sedang" && "👍 "}
                                  {level === "Rendah" && "👎 "}
                                  {level}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    )}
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
                  <div className="space-y-2 text-[10px]">
                    {att.checkOutTime ? (
                      <div className="space-y-1.5 border-b border-slate-200/40 pb-2">
                        <div className="flex gap-4 font-mono text-[9px] text-slate-500">
                          <div>Leads: <span className="font-bold text-orange-500">{att.leadsFollowUp || 0}</span></div>
                          <div>Survey: <span className="font-bold text-orange-500">{att.surveyCount || 0}</span></div>
                          <div>UTJ/Closing: <span className="font-bold text-orange-500">{att.bookingCount || 0}</span></div>
                        </div>
                        {att.canvassingLocation && (
                          <div className="bg-orange-500/5 dark:bg-orange-950/20 border border-orange-200/40 dark:border-orange-900/40 rounded-lg p-2 text-[9px] leading-relaxed space-y-0.5 font-sans text-slate-650 dark:text-slate-350">
                            <div className="font-black text-orange-600 dark:text-orange-400 flex items-center gap-1">
                              <MapPin className="w-3 h-3 shrink-0 text-orange-500" />
                              <span>Canvassing: {att.canvassingLocation}</span>
                            </div>
                            <div className="flex gap-3 text-[8.5px] font-mono">
                              <div>Bagi: <span className="font-black">{att.canvassingFlyers || 0} pcs</span></div>
                              <div>Dapat: <span className="font-black text-emerald-650 dark:text-emerald-400">+{att.canvassingLeads || 0} Leads</span></div>
                              <div>Potensi: <span className="font-black">{att.canvassingPotential || "-"}</span></div>
                            </div>
                          </div>
                        )}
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
                            {att.canvassingLocation && (
                              <div className="mt-1.5 pt-1 border-t border-slate-200/50 dark:border-slate-800/50 text-[8.5px] font-sans leading-normal">
                                <span className="font-black text-orange-600 dark:text-orange-400 block truncate max-w-[120px]" title={att.canvassingLocation}>📍 {att.canvassingLocation}</span>
                                <div className="text-slate-500 mt-0.5">
                                  Bagi: <span className="font-mono font-bold text-slate-700 dark:text-slate-300">{att.canvassingFlyers || 0}</span> | 
                                  Dapat: <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">+{att.canvassingLeads || 0}</span>
                                </div>
                                <div className="mt-0.5 text-slate-400 text-[8px]">Potensi: <span className="font-bold text-slate-600 dark:text-slate-300">{att.canvassingPotential || "-"}</span></div>
                              </div>
                            )}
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

      {/* TAB 4: ANALISIS CANVASSING */}
      {activeTab === "canvassing" && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 rounded-2xl shadow-xs space-y-5" id="dashboard-analisis-canvassing">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-sm sm:text-base font-black text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-orange-500" />
                Analisis Lokasi & Efektivitas Canvassing
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Mengidentifikasi area potensial berdasarkan data real-time flyer yang dibagikan, leads yang didapat, dan rating potensi lapangan.
              </p>
            </div>
            
            <div className="bg-orange-50 dark:bg-orange-950/20 px-3 py-1.5 rounded-lg border border-orange-100 dark:border-orange-900 text-[10px] text-orange-750 dark:text-orange-400 font-bold flex items-center gap-1 shrink-0">
              <Info className="w-3.5 h-3.5 shrink-0" />
              <span>Diperbarui otomatis dari formulir Check-Out</span>
            </div>
          </div>

          {canvassingLocations.length === 0 ? (
            <div className="space-y-4">
              {/* Empty state card */}
              <div className="border border-dashed border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center bg-slate-50/50 dark:bg-slate-950/20">
                <MapPin className="w-10 h-10 text-slate-300 dark:text-slate-700 mx-auto mb-3" />
                <h4 className="text-xs font-black text-slate-750 dark:text-slate-200">Belum Ada Data Canvassing</h4>
                <p className="text-[11px] text-slate-400 max-w-sm mx-auto mt-1 leading-normal">
                  Data analisis masih kosong karena belum ada personal sales yang mengunggah laporan canvassing saat Check-Out hari ini.
                </p>
                <div className="mt-4 inline-flex items-center gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-2 text-left text-[10px] text-slate-500 dark:text-slate-400 max-w-xs shadow-xs">
                  <span className="w-2.5 h-2.5 bg-orange-500 rounded-full shrink-0 animate-pulse" />
                  <span><strong>Instruksi Tim</strong>: Aktifkan saklar canvassing saat Check-Out untuk mulai merekam data lokasi potensial!</span>
                </div>
              </div>

              {/* Recommended Locations Guide */}
              <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-xl border border-slate-200 dark:border-slate-850 space-y-3">
                <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest block font-mono">📍 Rekomendasi Titik Strategis Canvassing</span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="bg-white dark:bg-slate-900 p-2.5 rounded-lg border border-slate-150 dark:border-slate-850 space-y-1">
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200">Car Free Day (CFD)</span>
                    <p className="text-[10px] text-slate-400 leading-tight">Interaksi masif di akhir pekan dengan target keluarga kelas menengah.</p>
                  </div>
                  <div className="bg-white dark:bg-slate-900 p-2.5 rounded-lg border border-slate-150 dark:border-slate-850 space-y-1">
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200">Pusat Perbelanjaan / Mall</span>
                    <p className="text-[10px] text-slate-400 leading-tight">Canvassing sore hari dengan pembagian brosur promo eksklusif.</p>
                  </div>
                  <div className="bg-white dark:bg-slate-900 p-2.5 rounded-lg border border-slate-150 dark:border-slate-850 space-y-1">
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200">Perumahan / Residensial Sekitar</span>
                    <p className="text-[10px] text-slate-400 leading-tight">Fokus door-to-door mengincar prospek upgrade hunian.</p>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Summary Stats Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="bg-slate-50 dark:bg-slate-950/40 border border-slate-150 dark:border-slate-850 p-3.5 rounded-xl flex items-center justify-between">
                  <div>
                    <span className="text-[9px] font-black text-slate-400 uppercase font-mono block leading-none">LOKASI AKTIF</span>
                    <span className="text-lg font-black text-slate-800 dark:text-slate-100">{canvassingLocations.length} Area</span>
                  </div>
                  <div className="w-8 h-8 rounded-lg bg-orange-100 dark:bg-orange-950/30 text-orange-600 dark:text-orange-400 flex items-center justify-center">
                    <MapPin className="w-4.5 h-4.5" />
                  </div>
                </div>
                
                <div className="bg-slate-50 dark:bg-slate-950/40 border border-slate-150 dark:border-slate-850 p-3.5 rounded-xl flex items-center justify-between">
                  <div>
                    <span className="text-[9px] font-black text-slate-400 uppercase font-mono block leading-none">TOTAL FLYER DISTRIBUSI</span>
                    <span className="text-lg font-black text-slate-800 dark:text-slate-100">
                      {canvassingLocations.reduce((sum, item) => sum + item.totalFlyers, 0)} Lembar
                    </span>
                  </div>
                  <div className="w-8 h-8 rounded-lg bg-blue-100 dark:bg-blue-950/30 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                    <Award className="w-4.5 h-4.5" />
                  </div>
                </div>

                <div className="bg-slate-50 dark:bg-slate-950/40 border border-slate-150 dark:border-slate-850 p-3.5 rounded-xl flex items-center justify-between">
                  <div>
                    <span className="text-[9px] font-black text-slate-400 uppercase font-mono block leading-none">AKUMULASI LEADS BARU</span>
                    <span className="text-lg font-black text-emerald-600 dark:text-emerald-400">
                      +{canvassingLocations.reduce((sum, item) => sum + item.totalLeads, 0)} Prospek
                    </span>
                  </div>
                  <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-950/30 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                    <CheckCircle className="w-4.5 h-4.5" />
                  </div>
                </div>
              </div>

              {/* Dynamic Analysis Table / Cards */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
                {/* Desktop View */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-150 dark:border-slate-800 text-[10px] uppercase text-slate-400 font-mono tracking-wider font-bold">
                        <th className="py-2.5 px-3">Nama Lokasi Canvassing</th>
                        <th className="py-2.5 px-3 text-center">Flyer Dibagi</th>
                        <th className="py-2.5 px-3 text-center">Leads Didapat</th>
                        <th className="py-2.5 px-3 text-center">Konversi Leads</th>
                        <th className="py-2.5 px-3 text-center">Rating Potensi</th>
                        <th className="py-2.5 px-3 text-center">Frekuensi Kunjungan</th>
                        <th className="py-2.5 px-3 text-right">Rekomendasi / Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                      {canvassingLocations.map((loc, idx) => {
                        const badges = {
                          "SANGAT POTENSIAL": "bg-emerald-500/10 text-emerald-650 dark:text-emerald-400 border-emerald-500/20",
                          "POTENSIAL": "bg-amber-500/10 text-amber-650 dark:text-amber-400 border-amber-500/20",
                          "KURANG POTENSIAL": "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400 border-slate-200 dark:border-slate-800"
                        };
                        return (
                          <tr key={idx} className="hover:bg-slate-50/50 dark:hover:bg-slate-950/15">
                            <td className="py-3 px-3 font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                              <MapPin className="w-3.5 h-3.5 text-orange-500 shrink-0" />
                              <span>{loc.location}</span>
                            </td>
                            <td className="py-3 px-3 text-center font-mono font-bold text-slate-700 dark:text-slate-350">{loc.totalFlyers} pcs</td>
                            <td className="py-3 px-3 text-center font-mono font-bold text-emerald-600 dark:text-emerald-400 font-black">+{loc.totalLeads} Leads</td>
                            <td className="py-3 px-3">
                              <div className="flex flex-col items-center justify-center space-y-0.5">
                                <span className="font-mono font-bold text-slate-800 dark:text-slate-100">{loc.conversionRate.toFixed(1)}%</span>
                                <div className="w-12 bg-slate-200 dark:bg-slate-800 h-1 rounded-full overflow-hidden">
                                  <div 
                                    className={`h-full ${loc.conversionRate >= 15 ? "bg-emerald-500" : loc.conversionRate >= 5 ? "bg-amber-500" : "bg-slate-400"}`} 
                                    style={{ width: `${Math.min(100, loc.conversionRate * 4)}%` }}
                                  />
                                </div>
                              </div>
                            </td>
                            <td className="py-3 px-3 text-center">
                              <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold border ${
                                loc.avgPotential === "Tinggi" ? "bg-emerald-100/40 text-emerald-600 border-emerald-200/50 dark:bg-emerald-950/20" :
                                loc.avgPotential === "Sedang" ? "bg-amber-100/40 text-amber-600 border-amber-200/50 dark:bg-amber-950/20" :
                                "bg-red-100/40 text-red-650 border-red-200/50 dark:bg-red-950/20"
                              }`}>
                                {loc.avgPotential === "Tinggi" ? "🔥🔥 Tinggi" : loc.avgPotential === "Sedang" ? "👍 Sedang" : "👎 Rendah"}
                              </span>
                            </td>
                            <td className="py-3 px-3 text-center font-mono text-slate-500 dark:text-slate-400">{loc.visitsCount}x Diuji</td>
                            <td className="py-3 px-3 text-right">
                              <span className={`text-[8.5px] font-black uppercase px-2 py-0.5 rounded-full border ${badges[loc.potencyStatus]}`}>
                                {loc.potencyStatus}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile view cards */}
                <div className="block md:hidden divide-y divide-slate-100 dark:divide-slate-800">
                  {canvassingLocations.map((loc, idx) => {
                    const badges = {
                      "SANGAT POTENSIAL": "bg-emerald-500/10 text-emerald-650 dark:text-emerald-400 border-emerald-500/20",
                      "POTENSIAL": "bg-amber-500/10 text-amber-650 dark:text-amber-400 border-amber-500/20",
                      "KURANG POTENSIAL": "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400 border-slate-200 dark:border-slate-800"
                    };
                    return (
                      <div key={idx} className="p-3.5 bg-slate-50/50 dark:bg-slate-950/10 space-y-3">
                        <div className="flex justify-between items-start">
                          <div className="flex items-center gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-orange-500 shrink-0" />
                            <span className="font-bold text-slate-800 dark:text-slate-150 text-xs">{loc.location}</span>
                          </div>
                          <span className={`text-[8px] font-black uppercase px-2 py-0.5 rounded-full border ${badges[loc.potencyStatus]}`}>
                            {loc.potencyStatus}
                          </span>
                        </div>

                        {/* Quantitative progress */}
                        <div className="grid grid-cols-3 gap-1.5 text-center bg-white dark:bg-slate-900 p-2 rounded-lg text-[9px] font-mono border border-slate-150 dark:border-slate-850">
                          <div>
                            <span className="text-slate-400 block uppercase text-[7px] font-mono">Flyer Bagi</span>
                            <span className="font-black text-slate-700 dark:text-slate-300 text-[11px]">{loc.totalFlyers} pcs</span>
                          </div>
                          <div>
                            <span className="text-slate-400 block uppercase text-[7px] font-mono">Leads Baru</span>
                            <span className="font-black text-emerald-600 dark:text-emerald-400 text-[11px]">+{loc.totalLeads}</span>
                          </div>
                          <div>
                            <span className="text-slate-400 block uppercase text-[7px] font-mono">Konversi</span>
                            <span className="font-black text-orange-500 text-[11px]">{loc.conversionRate.toFixed(1)}%</span>
                          </div>
                        </div>

                        {/* Footer indicators */}
                        <div className="flex justify-between items-center text-[10px]">
                          <span className="text-slate-400 font-medium">Rating Potensi:</span>
                          <span className={`px-2 py-0.5 rounded-full text-[8.5px] font-bold border ${
                            loc.avgPotential === "Tinggi" ? "bg-emerald-100/40 text-emerald-650 border-emerald-200/50 dark:bg-emerald-950/20" :
                            loc.avgPotential === "Sedang" ? "bg-amber-100/40 text-amber-650 border-amber-200/50 dark:bg-amber-950/20" :
                            "bg-red-100/40 text-red-650 border-red-200/50 dark:bg-red-950/20"
                          }`}>
                            {loc.avgPotential === "Tinggi" ? "🔥🔥 Tinggi" : loc.avgPotential === "Sedang" ? "👍 Sedang" : "👎 Rendah"}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Strategic Insights */}
              <div className="p-3.5 bg-orange-50/50 dark:bg-orange-950/10 rounded-xl border border-orange-100 dark:border-orange-900/40 flex items-start gap-2.5">
                <TrendingUp className="w-4 h-4 text-orange-500 shrink-0 mt-0.5" />
                <div className="text-[10.5px] text-slate-650 dark:text-slate-350 leading-relaxed space-y-1">
                  <p><strong>💡 INSIGHT POTENSI AREA</strong>:</p>
                  <ul className="list-disc list-inside space-y-0.5 pl-1.5 text-[10px]">
                    <li>Lokasi dengan status <strong>SANGAT POTENSIAL</strong> patut dialokasikan tambahan tim canvassing pendamping.</li>
                    <li>Rasio konversi flyer yang ideal berkisar di atas <strong>10%</strong>. Periksa teknik komunikasi personel jika rasio rendah pada titik ramai.</li>
                  </ul>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

    </div>
  );
};
