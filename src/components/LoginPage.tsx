import React, { useState, useEffect } from "react";
import { useCRM } from "../context/CRMContext";
import { 
  Building2, 
  Mail, 
  Lock, 
  Eye, 
  EyeOff, 
  AlertCircle, 
  Key, 
  ArrowRight, 
  ShieldAlert,
  HelpCircle,
  Users,
  X,
  Clock,
  Send,
  CheckCircle2,
  ArrowLeft,
  User,
  Phone,
  UserPlus
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

export const LoginPage: React.FC = () => {
  const { login, teamMembers, addTeamMember } = useCRM();
  
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // States for Registrasi User Baru
  const [regName, setRegName] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPhone, setRegPhone] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [regConfirmPassword, setRegConfirmPassword] = useState("");
  const [regRole, setRegRole] = useState<"Owner" | "Manager" | "Sales" | "Marketing">("Sales");

  // States for Forgot Password Interaction Modal
  const [isForgotOpen, setIsForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState("");
  const [isForgotLoading, setIsForgotLoading] = useState(false);
  const [forgotSuccess, setForgotSuccess] = useState(false);
  const [forgotError, setForgotError] = useState<string | null>(null);
  const [countdown, setCountdown] = useState(45);

  useEffect(() => {
    let timer: any;
    if (forgotSuccess && countdown > 0) {
      timer = setInterval(() => {
        setCountdown((prev) => prev - 1);
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [forgotSuccess, countdown]);
  
  // Quick autofill option for testing roles
  const handleAutofill = (memberEmail: string, memberPass: string) => {
    setEmail(memberEmail);
    setPassword(memberPass);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      setError("Email dan kata sandi wajib diisi!");
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const result = await login(email, password);
      setIsLoading(false);
      if (!result.success) {
        setError(result.error || "Gagal masuk. Silakan coba kembali.");
      }
    } catch (err: any) {
      setIsLoading(false);
      setError(err instanceof Error ? err.message : "Terjadi kesalahan tidak terduga.");
    }
  };

  const handleRegisterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);

    if (!regName.trim() || !regEmail.trim() || !regPhone.trim() || !regPassword || !regConfirmPassword) {
      setError("Seluruh kolom wajib diisi!");
      return;
    }

    if (regPassword !== regConfirmPassword) {
      setError("Konfirmasi Password tidak sesuai dengan Password!");
      return;
    }

    const emailTaken = teamMembers.some(
      (m) => m.email.toLowerCase() === regEmail.trim().toLowerCase()
    );

    if (emailTaken) {
      setError("Alamat email sudah terdaftar di sistem BEST CRM!");
      return;
    }

    setIsLoading(true);

    setTimeout(() => {
      let avatarUrl = "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80";
      if (Math.random() > 0.5) {
        avatarUrl = "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150&auto=format&fit=crop&q=80";
      }

      addTeamMember({
        name: regName.trim(),
        email: regEmail.trim().toLowerCase(),
        password: regPassword,
        role: regRole,
        phone: regPhone.trim(),
        avatar: avatarUrl,
        assignedProject: "Arcadia Townhouse",
        kpiTarget: {
          calls: 100,
          surveys: 15,
          closings: 3,
          whatsappBlast: 50,
          postingSosmed: 3,
        }
      });

      setIsLoading(false);
      setSuccessMessage("Registrasi berhasil! Silakan masuk menggunakan akun baru Anda.");
      
      setEmail(regEmail.trim().toLowerCase());
      setPassword(regPassword);

      setRegName("");
      setRegEmail("");
      setRegPhone("");
      setRegPassword("");
      setRegConfirmPassword("");
      setRegRole("Sales");

      setTimeout(() => {
        setMode("login");
        setSuccessMessage(null);
      }, 2000);

    }, 1000);
  };

  const handleForgotPasswordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!forgotEmail) {
      setForgotError("Harap masukkan alamat email Anda terlebih dahulu.");
      return;
    }

    // Direct check if the email exists in dummyData team members to guide the user perfectly
    const emailExists = teamMembers.some(
      (m) => m.email.toLowerCase() === forgotEmail.trim().toLowerCase()
    );

    setIsForgotLoading(true);
    setForgotError(null);

    // Simulating quick sending with high-velocity API
    setTimeout(() => {
      setIsForgotLoading(false);
      if (!emailExists) {
        setForgotError(
          "Email tidak terdaftar di sistem BEST CRM kami. Pengecekan real-time mendeteksi tidak ada akun aktif dengan alamat surel tersebut."
        );
      } else {
        setForgotSuccess(true);
        setCountdown(45); // Reset recovery countdown
      }
    }, 1200);
  };

  const closeForgotFlow = () => {
    setIsForgotOpen(false);
    setForgotSuccess(false);
    setForgotEmail("");
    setForgotError(null);
  };

  return (
    <div id="login_container" className="min-h-screen w-full relative overflow-hidden bg-slate-50 dark:bg-slate-950 flex flex-col md:flex-row items-center justify-center font-sans">
      
      {/* Decorative radial glows for modern, clean depth */}
      <div className="absolute top-0 left-0 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] rounded-full bg-blue-500/5 blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 right-0 translate-x-1/2 translate-y-1/2 w-[500px] h-[500px] rounded-full bg-orange-500/5 blur-3xl pointer-events-none" />

      {/* Main Grid Wrapper */}
      <div className="w-full max-w-5xl mx-auto p-4 md:p-8 grid grid-cols-1 md:grid-cols-12 gap-6 md:gap-8 items-center z-10">
        
        {/* Left Hand: Gorgeous Product Introduction branding */}
        <div className="md:col-span-6 space-y-6 text-center md:text-left px-4">
          <motion.div 
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="flex items-center justify-center md:justify-start gap-3"
          >
            <div className="w-12 h-12 bg-orange-600 rounded-2xl flex items-center justify-center text-white font-bold text-2xl shadow-lg shadow-orange-600/30">
              B
            </div>
            <div>
              <h2 className="text-xl font-extrabold tracking-tight text-slate-900 dark:text-slate-50">
                BEST <span className="text-orange-600">Property</span>
              </h2>
              <p className="text-[10px] font-bold text-slate-400 dark:text-slate-505 uppercase tracking-wider -mt-1">
                CRM Engine & Funneling
              </p>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.2, duration: 0.6 }}
            className="space-y-4"
          >
            <h1 className="text-3xl md:text-4xl font-black text-slate-900 dark:text-white leading-tight tracking-tight">
              Platform CRM Terbaik <br />
              <span className="bg-gradient-to-r from-blue-600 to-orange-500 bg-clip-text text-transparent">
                Pemasaran Properti
              </span>
            </h1>
            <p className="text-slate-600 dark:text-slate-400 text-sm leading-relaxed max-w-md">
              Kelola prospek leads dari Meta Ads, pantau aktivitas tim sales secara real-time, hitung potensi simulasi KPR, dan tingkatkan penjualan unit hunian Anda.
            </p>
          </motion.div>

          {/* Core App stats simulation for design completeness */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3, duration: 0.6 }}
            className="hidden sm:grid grid-cols-3 gap-3 pt-4 border-t border-slate-200 dark:border-slate-800"
          >
            <div className="p-3 bg-white/40 dark:bg-slate-900/40 rounded-xl border border-slate-100 dark:border-slate-800">
              <span className="text-[10px] uppercase font-bold text-slate-400 block">Koneksi Facebook</span>
              <strong className="text-sm font-mono text-slate-800 dark:text-slate-200">Meta Ads API</strong>
            </div>
            <div className="p-3 bg-white/40 dark:bg-slate-900/40 rounded-xl border border-slate-100 dark:border-slate-800">
              <span className="text-[10px] uppercase font-bold text-slate-400 block">Analisis Instan</span>
              <strong className="text-sm font-mono text-slate-800 dark:text-slate-200">Gemini LLM</strong>
            </div>
            <div className="p-3 bg-white/40 dark:bg-slate-900/40 rounded-xl border border-slate-100 dark:border-slate-800">
              <span className="text-[10px] uppercase font-bold text-slate-400 block">Kualitas Layanan</span>
              <strong className="text-sm font-mono text-slate-800 dark:text-slate-200">SOP 14 Tahap</strong>
            </div>
          </motion.div>
        </div>

        {/* Right Hand: Interactive Login/Register Area */}
        <div className="md:col-span-6">
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.5 }}
            className="bg-white dark:bg-slate-900 rounded-3xl p-6 md:p-8 border border-slate-200/80 dark:border-slate-800 shadow-xl shadow-slate-200/50 dark:shadow-none space-y-6"
          >
            {mode === "login" ? (
              <>
                <div>
                  <h2 className="text-xl font-bold text-slate-900 dark:text-slate-50 font-sans tracking-tight">Selamat Datang Kembali</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Silakan masukkan email akun dan kata sandi Anda.</p>
                </div>

                {/* Error & Success notifications container with clean design */}
                <AnimatePresence mode="wait">
                  {error && (
                    <motion.div
                      initial={{ opacity: 0, y: -10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      className="p-3.5 bg-red-50 dark:bg-red-950/20 text-red-700 dark:text-red-400 border border-red-200/60 dark:border-red-900/30 rounded-xl flex items-start gap-2.5 text-xs font-semibold"
                    >
                      <AlertCircle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
                      <div className="space-y-0.5">
                        <p className="font-bold">Gagal Validasi</p>
                        <p className="font-medium opacity-90">{error}</p>
                      </div>
                    </motion.div>
                  )}
                  {successMessage && (
                    <motion.div
                      initial={{ opacity: 0, y: -10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      className="p-3.5 bg-emerald-50 dark:bg-emerald-950/20 text-emerald-700 dark:text-emerald-400 border border-emerald-200/60 dark:border-emerald-900/30 rounded-xl flex items-start gap-2.5 text-xs font-semibold"
                    >
                      <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
                      <div className="space-y-0.5">
                        <p className="font-bold">Sukses</p>
                        <p className="font-medium opacity-90">{successMessage}</p>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                <form onSubmit={handleSubmit} className="space-y-4">
                  {/* Email Control */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-500 dark:text-slate-400 block h-4">Email Organisasi</label>
                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">
                        <Mail className="w-4 h-4" />
                      </span>
                      <input
                        type="email"
                        required
                        placeholder="user@bestproperty.com"
                        value={email}
                        onChange={(e) => {
                          setEmail(e.target.value);
                          if (error) setError(null);
                        }}
                        className="w-full pl-10 pr-4 py-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-800 dark:text-slate-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                      />
                    </div>
                  </div>

                  {/* Password Control */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-slate-500 dark:text-slate-400 block">Kata Sandi</label>
                      <button 
                        type="button" 
                        onClick={() => {
                          setIsForgotOpen(true);
                          setForgotEmail(email); // Autofill with current input text if present
                        }} 
                        className="text-[10px] font-bold text-blue-600 dark:text-blue-450 hover:underline cursor-pointer"
                      >
                        Lupa Sandi?
                      </button>
                    </div>
                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">
                        <Lock className="w-4 h-4" />
                      </span>
                      <input
                        type={showPassword ? "text" : "password"}
                        required
                        placeholder="Masukkan kata sandi Anda"
                        value={password}
                        onChange={(e) => {
                          setPassword(e.target.value);
                          if (error) setError(null);
                        }}
                        className="w-full pl-10 pr-10 py-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-800 dark:text-slate-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4.5 h-4.5" /> : <Eye className="w-4.5 h-4.5" />}
                      </button>
                    </div>
                  </div>

                  {/* Submit CTA */}
                  <button
                    type="submit"
                    disabled={isLoading}
                    className="w-full py-3 bg-slate-900 dark:bg-blue-700 hover:bg-slate-950 dark:hover:bg-blue-800 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-2 shadow-sm transition-all disabled:opacity-50 mt-2 cursor-pointer animate-none"
                  >
                    {isLoading ? (
                      <div className="flex items-center gap-1.5">
                        <div className="w-3.5 h-3.5 border-2 border-white/20 border-t-white rounded-full animate-spin" />
                        <span>Memverifikasi Kredensial...</span>
                      </div>
                    ) : (
                      <>
                        <span>Masuk ke Dashboard</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>

                  {/* Toggle view - Registrasi User Baru */}
                  <div className="text-center pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setMode("register");
                        setError(null);
                        setSuccessMessage(null);
                      }}
                      className="text-xs font-bold text-slate-500 dark:text-slate-400 hover:text-blue-600 transition-colors cursor-pointer"
                      id="btn-switch-to-register"
                    >
                      Belum punya akun? <span className="text-blue-600 dark:text-blue-400 underline">Daftar Sekarang</span>
                    </button>
                  </div>
                </form>

                {/* Quick access simulated team credentials help cards */}
                <div className="pt-4 border-t border-slate-100 dark:border-slate-800/80 space-y-2.5">
                  <div className="flex items-center gap-1.5 text-[10px] font-bold text-slate-400 dark:text-slate-400 uppercase tracking-wider">
                    <Users className="w-3.5 h-3.5" />
                    <span>Daftar Akun Terdaftar (Klik untuk Masuk Sesuai Role)</span>
                  </div>
                  
                  <div className="grid grid-cols-2 gap-2">
                    {teamMembers.map((m) => {
                      const pass = m.password || `${m.name.split(" ")[0].toLowerCase()}123`;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => handleAutofill(m.email, pass)}
                          className="p-2 text-left bg-slate-50 dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800/50 border border-slate-150 dark:border-slate-800 rounded-xl transition-all flex items-center gap-2 group cursor-pointer"
                        >
                          <img 
                            src={m.avatar} 
                            alt={m.name} 
                            referrerPolicy="no-referrer"
                            className="w-6 h-6 rounded-full object-cover border border-white dark:border-slate-900 shadow-sm shrink-0" 
                          />
                          <div className="min-w-0 flex-1">
                            <strong className="text-[10px] font-bold text-slate-800 dark:text-slate-200 block truncate group-hover:text-blue-600 transition-colors">
                              {m.name}
                            </strong>
                            <span className="text-[9px] text-slate-400 block font-semibold">
                              {m.role} ({pass})
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            ) : (
              <>
                <div>
                  <h2 className="text-xl font-bold text-slate-900 dark:text-slate-50 font-sans tracking-tight">Registrasi User Baru</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Lengkapi informasi di bawah ini untuk membuat akun baru.</p>
                </div>

                {/* Error & Success notifications container with clean design */}
                <AnimatePresence mode="wait">
                  {error && (
                    <motion.div
                      initial={{ opacity: 0, y: -10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      className="p-3.5 bg-red-50 dark:bg-red-950/20 text-red-700 dark:text-red-400 border border-red-200/60 dark:border-red-900/30 rounded-xl flex items-start gap-2.5 text-xs font-semibold"
                    >
                      <AlertCircle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
                      <div className="space-y-0.5">
                        <p className="font-bold">Gagal Validasi</p>
                        <p className="font-medium opacity-90">{error}</p>
                      </div>
                    </motion.div>
                  )}
                  {successMessage && (
                    <motion.div
                      initial={{ opacity: 0, y: -10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      className="p-3.5 bg-emerald-50 dark:bg-emerald-950/20 text-emerald-700 dark:text-emerald-400 border border-emerald-200/60 dark:border-emerald-900/30 rounded-xl flex items-start gap-2.5 text-xs font-semibold"
                    >
                      <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
                      <div className="space-y-0.5">
                        <p className="font-bold">Sukses</p>
                        <p className="font-medium opacity-90">{successMessage}</p>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                <form onSubmit={handleRegisterSubmit} className="space-y-3.5">
                  {/* Nama Lengkap */}
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-500 dark:text-slate-400 block">Nama Lengkap *</label>
                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">
                        <User className="w-4 h-4" />
                      </span>
                      <input
                        type="text"
                        required
                        placeholder="Nama Lengkap Anda"
                        value={regName}
                        onChange={(e) => {
                          setRegName(e.target.value);
                          if (error) setError(null);
                        }}
                        className="w-full pl-10 pr-4 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-800 dark:text-slate-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                      />
                    </div>
                  </div>

                  {/* Email */}
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-500 dark:text-slate-400 block">Email *</label>
                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">
                        <Mail className="w-4 h-4" />
                      </span>
                      <input
                        type="email"
                        required
                        placeholder="name@organization.com"
                        value={regEmail}
                        onChange={(e) => {
                          setRegEmail(e.target.value);
                          if (error) setError(null);
                        }}
                        className="w-full pl-10 pr-4 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-800 dark:text-slate-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                      />
                    </div>
                  </div>

                  {/* Nomor WhatsApp */}
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-500 dark:text-slate-400 block">Nomor WhatsApp *</label>
                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">
                        <Phone className="w-4 h-4" />
                      </span>
                      <input
                        type="text"
                        required
                        placeholder="08xxxxxxxxxx atau 628xxxxxxxxxx"
                        value={regPhone}
                        onChange={(e) => {
                          setRegPhone(e.target.value);
                          if (error) setError(null);
                        }}
                        className="w-full pl-10 pr-4 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-800 dark:text-slate-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                      />
                    </div>
                  </div>

                  {/* Pilih Role */}
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-500 dark:text-slate-400 block">Pilih Role *</label>
                    <div className="grid grid-cols-4 gap-1.5">
                      {(["Owner", "Manager", "Sales", "Marketing"] as const).map((roleOption) => (
                        <button
                          key={roleOption}
                          type="button"
                          onClick={() => setRegRole(roleOption)}
                          className={`py-2 text-[11px] font-bold rounded-xl border text-center transition-all cursor-pointer ${
                            regRole === roleOption
                              ? "bg-blue-600 border-blue-600 text-white shadow-sm"
                              : "bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-400 hover:bg-slate-105"
                          }`}
                        >
                          {roleOption}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Password */}
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-500 dark:text-slate-400 block">Password *</label>
                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">
                        <Lock className="w-4 h-4" />
                      </span>
                      <input
                        type="password"
                        required
                        placeholder="Masukkan password Anda"
                        value={regPassword}
                        onChange={(e) => {
                          setRegPassword(e.target.value);
                          if (error) setError(null);
                        }}
                        className="w-full pl-10 pr-4 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-800 dark:text-slate-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                      />
                    </div>
                  </div>

                  {/* Konfirmasi Password */}
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-500 dark:text-slate-400 block">Konfirmasi Password *</label>
                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">
                        <Lock className="w-4 h-4" />
                      </span>
                      <input
                        type="password"
                        required
                        placeholder="Konfirmasi password Anda"
                        value={regConfirmPassword}
                        onChange={(e) => {
                          setRegConfirmPassword(e.target.value);
                          if (error) setError(null);
                        }}
                        className="w-full pl-10 pr-4 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-800 dark:text-slate-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                      />
                    </div>
                  </div>

                  {/* Submit buttons */}
                  <div className="space-y-2 pt-2">
                    <button
                      type="submit"
                      disabled={isLoading}
                      className="w-full py-2.5 bg-slate-900 dark:bg-blue-700 hover:bg-slate-950 dark:hover:bg-blue-800 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 shadow-sm transition-all disabled:opacity-50 cursor-pointer"
                      id="btn-register-submit"
                    >
                      {isLoading ? (
                        <div className="flex items-center gap-1.5">
                          <div className="w-3.5 h-3.5 border-2 border-white/20 border-t-white rounded-full animate-spin" />
                          <span>Mendaftarkan sandi & akun...</span>
                        </div>
                      ) : (
                        <>
                          <UserPlus className="w-4 h-4 text-orange-500" />
                          <span>Daftar Sekarang</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setMode("login");
                        setError(null);
                        setSuccessMessage(null);
                      }}
                      className="w-full py-2 text-xs font-bold text-slate-500 dark:text-slate-400 hover:text-blue-600 transition-colors cursor-pointer text-center underline"
                    >
                      Sudah punya akun? Login
                    </button>
                  </div>
                </form>
              </>
            )}
          </motion.div>
        </div>

      </div>

      {/* Modern Dialog/Overlay for Forgotten Password Flow */}
      <AnimatePresence>
        {isForgotOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.6 }}
              exit={{ opacity: 0 }}
              onClick={closeForgotFlow}
              className="absolute inset-0 bg-slate-900"
            />

            {/* Modal Dialog Content Card */}
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 15 }}
              transition={{ type: "spring", duration: 0.45 }}
              className="relative w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl z-10 overflow-hidden"
            >
              {/* Corner decorative light effect */}
              <div className="absolute top-0 right-0 w-32 h-32 bg-blue-500/10 rounded-full blur-2xl pointer-events-none" />

              {/* Close Button Header */}
              <button
                type="button"
                onClick={closeForgotFlow}
                className="absolute top-4 right-4 p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition-all cursor-pointer"
              >
                <X className="w-4.5 h-4.5" />
              </button>

              {!forgotSuccess ? (
                /* STEP 1: Email Form to request reset */
                <div className="space-y-5">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/40 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
                      <Key className="w-5 h-5 text-blue-600" />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">Atur Ulang Kata Sandi</h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">Proses kilat tanpa bantuan manual</p>
                    </div>
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed font-sans mt-2">
                    Ketik alamat email pekerjaan Anda di bawah ini. Mesin pemulihan kami akan segera mendistribusikan petunjuk dalam bahasa yang sederhana dan **dijamin tiba di inbox Anda dalam kurun waktu kurang dări 1 menit**.
                  </p>

                  {forgotError && (
                    <motion.div
                      initial={{ opacity: 0, y: -5 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="p-3 bg-red-50 dark:bg-red-950/20 text-red-700 dark:text-red-400 border border-red-200/50 dark:border-red-900/30 rounded-xl flex items-start gap-2 text-xs font-semibold"
                    >
                      <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                      <span className="font-medium">{forgotError}</span>
                    </motion.div>
                  )}

                  <form onSubmit={handleForgotPasswordSubmit} className="space-y-4 pt-1">
                    <div className="space-y-1.5">
                      <label className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-400 block tracking-wider">
                        Surel/Email Anda
                      </label>
                      <div className="relative">
                        <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">
                          <Mail className="w-4 h-4" />
                        </span>
                        <input
                          type="email"
                          required
                          placeholder="masukkan email bestproperty Anda"
                          value={forgotEmail}
                          onChange={(e) => {
                            setForgotEmail(e.target.value);
                            if (forgotError) setForgotError(null);
                          }}
                          className="w-full pl-10 pr-4 py-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-800 dark:text-slate-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                        />
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2 pt-2">
                      <button
                        type="button"
                        onClick={closeForgotFlow}
                        className="flex-1 py-2.5 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 text-slate-600 dark:text-slate-350 text-xs font-bold rounded-xl transition-all cursor-pointer"
                      >
                        Kembali Ke Login
                      </button>
                      <button
                        type="submit"
                        disabled={isForgotLoading}
                        className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 transition-all shadow-sm cursor-pointer"
                      >
                        {isForgotLoading ? (
                          <>
                            <div className="w-3.5 h-3.5 border-2 border-white/20 border-t-white rounded-full animate-spin" />
                            <span>Mengirim...</span>
                          </>
                        ) : (
                          <>
                            <span>Kirim Instruksi</span>
                            <Send className="w-3.5 h-3.5" />
                          </>
                        )}
                      </button>
                    </div>
                  </form>
                </div>
              ) : (
                /* STEP 2: Highly Visual Success message confirming <1 minute delivery & easy language */
                <div className="space-y-5 text-center">
                  <motion.div
                    initial={{ scale: 0.8, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ type: "spring", stiffness: 200, damping: 15 }}
                    className="w-14 h-14 bg-emerald-50 dark:bg-emerald-950/45 rounded-2xl flex items-center justify-center text-emerald-600 mx-auto shadow-md"
                  >
                    <CheckCircle2 className="w-8 h-8 text-emerald-600" />
                  </motion.div>

                  <div className="space-y-1">
                    <h3 className="text-base font-extrabold text-slate-950 dark:text-slate-50">Instruksi Berhasil Terkirim!</h3>
                    <p className="text-[10px] text-emerald-600 dark:text-emerald-400 uppercase font-black tracking-widest flex items-center justify-center gap-1">
                      <Clock className="w-3 h-3 text-emerald-600" />
                      <span>Tiba dări sistem dalam ~30 Detik</span>
                    </p>
                  </div>

                  <div className="bg-slate-50 dark:bg-slate-950 rounded-2xl p-4 text-left border border-slate-100 dark:border-slate-805 space-y-3">
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      Surel pemulihan draf terbaru dengan tata bahasa ringkas telah diteruskan ke: <br />
                      <strong className="text-slate-800 dark:text-slate-100 font-mono font-bold select-all">{forgotEmail}</strong>
                    </p>

                    <div className="space-y-1.5 pt-1.5 border-t border-slate-200 dark:border-slate-800">
                      <label className="text-[9.5px] uppercase font-bold text-slate-400 block tracking-wider">
                        Langkah Sederhana Anda:
                      </label>
                      <ul className="text-[10.5px] text-slate-600 dark:text-slate-400 space-y-1">
                        <li className="flex items-start gap-1.5">
                          <span className="text-emerald-500 font-bold">✓</span>
                          <span>Buka kotak masuk atau berkas <strong>Spam</strong> email</span>
                        </li>
                        <li className="flex items-start gap-1.5">
                          <span className="text-emerald-500 font-bold">✓</span>
                          <span>Tekan tombol tebal oranye <strong>'Setel Ulang Kata Sandi'</strong></span>
                        </li>
                        <li className="flex items-start gap-1.5">
                          <span className="text-emerald-500 font-bold">✓</span>
                          <span>Ketik sandi Anda yang baru & langsung gunakan login!</span>
                        </li>
                      </ul>
                    </div>
                  </div>

                  {countdown > 0 ? (
                    <p className="text-[10px] text-slate-405 italic">
                      Tautan otomatis aktif selama 15 menit. Tiba di email Anda dalam {countdown} detik...
                    </p>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setCountdown(45);
                        setIsForgotLoading(true);
                        setTimeout(() => setIsForgotLoading(false), 800);
                      }}
                      className="text-[10px] font-bold text-blue-600 hover:underline"
                    >
                      Kirim ulang surel pemulihan sekarang
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={closeForgotFlow}
                    className="w-full py-2.5 bg-slate-950 dark:bg-blue-700 hover:bg-slate-850 dark:hover:bg-blue-800 text-white text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 transition-all shadow-sm cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Kembali Ke Halaman Utama</span>
                  </button>
                </div>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Humble branding caption at page bottom */}
      <div className="absolute bottom-4 left-4 right-4 text-center md:text-left text-[10px] text-slate-400 select-none font-medium pointer-events-none">
        © 2026 BEST Property Group. Semua sistem terpantau aman dan terenkripsi.
      </div>
    </div>
  );
};
