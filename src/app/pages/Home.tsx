import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Menu, Settings, Bell, User } from "lucide-react";
import { useNavigate, useLocation } from "react-router";
import { WelcomeScreen } from "../components/WelcomeScreen";
import { AIChat } from "../components/AIChat";
import { SideMenu } from "../components/SideMenu";
import { useLanguage } from "../../contexts/LanguageContext";
import { supabase } from "../../lib/supabase";
import {
  CommunityNotificationRecord,
  listCommunityNotifications,
  markCommunityNotificationAsRead,
  warmCommunityFeed,
} from "../../lib/communityApi";
import { useAuth } from "../../contexts/AuthContext";

function HomeLoadingScreen() {
  return (
    <div
      className="luxury-app-bg relative flex min-h-screen items-center justify-center overflow-hidden"
      style={{ minHeight: "calc(var(--vh, 1vh) * 100)" }}
    >
      <div className="relative z-10 flex flex-col items-center gap-4 text-center">
        <div className="flex h-20 w-20 items-center justify-center rounded-lg border border-[#ead7b5]/24 bg-[#100d09]/80 shadow-2xl shadow-black/50">
          <div className="h-10 w-10 rounded-full border-2 border-[#dec28b]/70 border-t-transparent animate-spin" />
        </div>
        <div>
          <p className="text-base font-semibold text-[#f4ead8]">Preparando tu viaje</p>
          <p className="mt-1 text-sm text-[#b7a88f]">Cargando tu sesion y las secciones principales...</p>
        </div>
      </div>
    </div>
  );
}

export function Home() {
  const navigate = useNavigate();
  const { isAuthReady, user } = useAuth();
  const { t } = useLanguage();
  const [showNotifications, setShowNotifications] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [logoutLoading, setLogoutLoading] = useState(false);
  const [notifications, setNotifications] = useState<CommunityNotificationRecord[]>([]);
  const [notificationsError, setNotificationsError] = useState<string | null>(null);

  useEffect(() => {
    // Fix for mobile address bar height
    const setHeight = () => {
      document.documentElement.style.setProperty('--vh', `${window.innerHeight * 0.01}px`);
    };
    setHeight();
    window.addEventListener('resize', setHeight);

    return () => {
      window.removeEventListener('resize', setHeight);
    };
  }, []);

  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    if (location.state?.openMenu) {
      setMenuOpen(true);
      // Optional: clear state to avoid reopening on refresh
      navigate(location.pathname, { replace: true, state: {} });
    }
  }, [location, navigate]);

  const fetchNotifications = async () => {
    try {
      setNotificationsError(null);
      const records = await listCommunityNotifications();
      setNotifications(records);
    } catch (error: any) {
      console.error("Error loading notifications:", error);
      setNotificationsError(error?.message ?? "No se pudieron cargar las notificaciones.");
    }
  };

  useEffect(() => {
    if (!isAuthReady) return;

    if (!user) {
      setNotifications([]);
      return;
    }

    void fetchNotifications();
    void warmCommunityFeed();
  }, [isAuthReady, user?.id]);

  const getUserAvatarUrl = () =>
    user?.user_metadata?.avatar_url || user?.user_metadata?.picture || "";

  const getUserInitial = () =>
    user?.user_metadata?.full_name?.[0]?.toUpperCase() ||
    user?.email?.[0]?.toUpperCase() ||
    "V";

  const getUserName = () =>
    user?.user_metadata?.full_name ||
    user?.user_metadata?.username ||
    user?.email?.split('@')[0] ||
    "Viajero";

  const unreadNotifications = notifications.filter((notification) => !notification.read_at);

  const openNotification = async (notification: CommunityNotificationRecord) => {
    if (!notification.read_at) {
      try {
        await markCommunityNotificationAsRead(notification.id);
        setNotifications((prev) =>
          prev.map((item) =>
            item.id === notification.id
              ? { ...item, read_at: new Date().toISOString() }
              : item
          )
        );
      } catch (error) {
        console.error("Error marking notification as read:", error);
      }
    }

    setShowNotifications(false);
    navigate("/community");
  };

  const handleLogout = async () => {
    if (logoutLoading) return;

    setLogoutLoading(true);
    setShowUserMenu(false);
    setShowNotifications(false);
    setMenuOpen(false);

    const { error } = await supabase.auth.signOut({ scope: "local" });
    if (error) {
      console.error("Error signing out:", error);
      setLogoutLoading(false);
      return;
    }

    setNotifications([]);
    navigate("/", { replace: true });
  };

  if (!isAuthReady) {
    return <HomeLoadingScreen />;
  }

  if (!user) {
    return <WelcomeScreen />;
  }

  return (
    <div
      className="safe-area-shell luxury-app-bg relative flex flex-col overflow-hidden"
      style={{
        height: 'calc(var(--vh, 1vh) * 100)',
        boxSizing: 'border-box',
      }}
    >
      <SideMenu isOpen={menuOpen} onClose={() => setMenuOpen(false)} />

      <div className="pointer-events-none absolute inset-0 z-0 bg-[linear-gradient(180deg,rgba(244,234,216,0.04),transparent_42%,rgba(141,74,64,0.05))]" />

      {/* Top Navigation Bar - Now relative in flex col */}
      <header className="relative z-30 flex-shrink-0 border-b border-[#ead7b5]/12 bg-[#090705]/78 backdrop-blur-3xl">
        <div className="max-w-[2000px] mx-auto px-4 md:px-6 py-3 md:py-4 flex items-center justify-between">
          <div className="flex items-center gap-3 md:gap-4">
            <button
              onClick={() => setMenuOpen(true)}
              className="rounded-lg p-2 transition-all hover:bg-[#f4ead8]/8 active:scale-95"
              aria-label="Menu"
            >
              <Menu className="w-5 h-5 text-[#e6d8c1]/85" />
            </button>
            <div className="flex items-center gap-2 md:gap-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#ead7b5]/24 bg-[#15100a] shadow-lg shadow-black/30 md:h-9 md:w-9">
                <span className="text-[10px] font-bold text-[#dec28b] md:text-xs">MTA</span>
              </div>
              <div>
                <h1 className="text-xs font-semibold leading-tight text-[#f4ead8] md:text-sm">My Travel Assistance</h1>
                <p className="hidden text-[10px] leading-tight text-[#b7a88f] sm:block">{t('home.tagline')}</p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 md:gap-3">
            {/* Notifications */}
            <div className="relative">
              <button
                onClick={() => {
                  const nextOpen = !showNotifications;
                  setShowNotifications(nextOpen);
                  setShowUserMenu(false);
                  if (nextOpen) fetchNotifications();
                }}
                className={`relative rounded-lg p-2 transition-all hover:bg-[#f4ead8]/8 active:scale-95 ${showNotifications ? 'bg-[#f4ead8]/10' : ''}`}
              >
                <Bell className="w-4 h-4 text-[#e6d8c1]/85 md:w-5 md:h-5" />
                {unreadNotifications.length > 0 && (
                  <div className="absolute top-1.5 right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#dec28b] px-1 ring-2 ring-[#090705]">
                    <span className="text-[9px] font-bold leading-none text-[#100d09]">
                      {unreadNotifications.length > 9 ? "9+" : unreadNotifications.length}
                    </span>
                  </div>
                )}
              </button>

              <AnimatePresence>
                {showNotifications && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setShowNotifications(false)} />
                    <motion.div
                      initial={{ opacity: 0, y: 10, scale: 0.95 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 10, scale: 0.95 }}
                      className="luxury-panel-strong absolute right-0 z-50 mt-2 w-72 overflow-hidden rounded-lg md:w-80"
                    >
                      <div className="border-b border-[#ead7b5]/10 bg-[#f4ead8]/5 p-4">
                        <h3 className="text-sm font-bold text-[#f4ead8]">{t('home.notificationsTitle')}</h3>
                      </div>
                      <div className="luxury-scrollbar max-h-96 overflow-y-auto">
                        {notificationsError && (
                          <div className="p-4 text-xs text-[#f0beb7]">
                            {notificationsError}
                            <button onClick={fetchNotifications} className="ml-2 underline">
                              Reintentar
                            </button>
                          </div>
                        )}

                        {!notificationsError && notifications.length === 0 && (
                          <div className="p-8 text-center">
                            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-lg border border-[#ead7b5]/12 bg-[#f4ead8]/5">
                              <Bell className="h-6 w-6 text-[#766a56]" />
                            </div>
                            <p className="text-xs text-[#8f8069]">{t('home.noNotifications')}</p>
                          </div>
                        )}

                        {!notificationsError && notifications.map((notification) => (
                          <button
                            key={notification.id}
                            onClick={() => openNotification(notification)}
                            className="flex w-full items-start gap-3 border-b border-[#ead7b5]/8 p-4 text-left transition-colors last:border-b-0 hover:bg-[#f4ead8]/6"
                          >
                            <img
                              src={notification.actor_avatar}
                              alt={notification.actor_name}
                              className="h-9 w-9 rounded-lg border border-[#ead7b5]/14 object-cover"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="text-xs leading-relaxed text-[#e6d8c1]">{notification.message}</p>
                              <p className="mt-1 text-[10px] text-[#8f8069]">
                                {new Date(notification.created_at).toLocaleString()}
                              </p>
                            </div>
                            {!notification.read_at && (
                              <span className="mt-1 h-2 w-2 flex-shrink-0 rounded-full bg-[#dec28b]" />
                            )}
                          </button>
                        ))}
                      </div>
                    </motion.div>
                  </>
                )}
              </AnimatePresence>
            </div>

            {/* Settings */}
            <button
              onClick={() => navigate("/settings")}
              className="rounded-lg p-2 transition-colors hover:bg-[#f4ead8]/8"
            >
              <Settings className="h-4 w-4 text-[#e6d8c1]/85 md:h-5 md:w-5" />
            </button>

            {/* User Avatar & Menu */}
            <div className="relative">
              <div
                onClick={() => {
                  setShowUserMenu(!showUserMenu);
                  setShowNotifications(false);
                }}
                className={`flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#ead7b5]/24 bg-[#15100a] shadow-lg shadow-black/30 transition-all hover:scale-105 active:scale-95 md:h-9 md:w-9 ${showUserMenu ? 'ring-2 ring-[#dec28b] ring-offset-2 ring-offset-[#090705]' : ''}`}
              >
                {getUserAvatarUrl() ? (
                  <img
                    src={getUserAvatarUrl()}
                    alt={getUserName()}
                    className="h-full w-full rounded-lg object-cover"
                  />
                ) : (
                  <span className="text-xs font-bold text-[#f4ead8]">{getUserInitial()}</span>
                )}
              </div>

              <AnimatePresence>
                {showUserMenu && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setShowUserMenu(false)} />
                    <motion.div
                      initial={{ opacity: 0, y: 10, scale: 0.95 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 10, scale: 0.95 }}
                      className="luxury-panel-strong absolute right-0 z-50 mt-2 w-52 overflow-hidden rounded-lg"
                    >
                      <div className="flex items-center gap-3 border-b border-[#ead7b5]/10 p-4">
                        <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#ead7b5]/20 bg-[#15100a]">
                          {getUserAvatarUrl() ? (
                            <img
                              src={getUserAvatarUrl()}
                              alt={getUserName()}
                              className="h-full w-full rounded-lg object-cover"
                            />
                          ) : (
                            <span className="text-[10px] font-bold text-[#f4ead8]">
                              {getUserInitial()}
                            </span>
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-[#f4ead8]">
                            {getUserName()}
                          </p>
                          <p className="truncate text-[10px] text-[#8f8069]">{user?.email || "@traveler"}</p>
                        </div>
                      </div>
                      <div className="p-1">
                        <button
                          onClick={() => {
                            setShowUserMenu(false);
                            navigate("/profile");
                          }}
                          className="flex w-full items-center gap-2 rounded-lg p-3 text-sm font-medium text-[#e6d8c1] transition-colors hover:bg-[#f4ead8]/7"
                        >
                          <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#ead7b5]/10 bg-[#f4ead8]/5">
                            <User className="w-4 h-4" />
                          </div>
                          Mi perfil
                        </button>
                        <button
                          onClick={handleLogout}
                          disabled={logoutLoading}
                          className="flex w-full items-center gap-2 rounded-lg p-3 text-sm font-medium text-[#f0beb7] transition-colors hover:bg-[#8d4a40]/12 disabled:cursor-not-allowed disabled:opacity-70"
                        >
                          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#8d4a40]/12">
                            {logoutLoading ? (
                              <span className="h-4 w-4 rounded-full border-2 border-red-300/70 border-t-transparent animate-spin" />
                            ) : (
                              <Menu className="w-4 h-4 rotate-180" />
                            )}
                          </div>
                          {t('home.logout')}
                        </button>
                      </div>
                    </motion.div>
                  </>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content - Full Height Chat Area */}
      <main className="relative flex-1 flex flex-col min-h-0 z-10 max-w-[2000px] w-full mx-auto">
        <AIChat />
      </main>
    </div>
  );
}
