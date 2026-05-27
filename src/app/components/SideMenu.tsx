import { motion, AnimatePresence } from "motion/react";
import { X, User, Calendar, Camera, Heart, Settings, Sparkles, Map } from "lucide-react";
import { useNavigate } from "react-router";
import { useState, useEffect } from "react";
import { useLanguage } from "../../contexts/LanguageContext";
import { useAuth } from "../../contexts/AuthContext";

interface SideMenuProps {
  isOpen: boolean;
  onClose: () => void;
}

export function SideMenu({ isOpen, onClose }: SideMenuProps) {
  const navigate = useNavigate();
  const [isMobile, setIsMobile] = useState(false);
  const { t } = useLanguage();
  const { user } = useAuth();

  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 768);
    checkMobile();
    window.addEventListener('resize', checkMobile);

    return () => {
      window.removeEventListener('resize', checkMobile);
    };
  }, []);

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
    t('menu.user');

  const menuItems = [
    { icon: User, label: t('menu.profile'), path: "/profile", color: "from-[#dec28b] to-[#ad8546]" },
    { icon: Calendar, label: t('menu.calendar'), path: "/calendar", color: "from-[#8f9b73] to-[#5f6a48]" },
    { icon: Map, label: t('menu.itineraries'), path: "/itineraries", color: "from-[#d7b98f] to-[#8b6b43]" },
    { icon: Camera, label: t('menu.community'), path: "/community", color: "from-[#8d4a40] to-[#5e2f2a]" },
    { icon: Heart, label: t('menu.favorites'), path: "/favorites", color: "from-[#c58f6a] to-[#8d4a40]" },
    { icon: Settings, label: t('menu.settings'), path: "/settings", color: "from-[#7f7361] to-[#3b342b]" },
  ];

  const handleNavigation = (path: string) => {
    navigate(path);
    onClose();
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop - No blur on mobile for fluid performance */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className={`fixed inset-0 z-40 bg-black/62 ${!isMobile ? 'backdrop-blur-sm' : ''}`}
          />

          {/* Menu - Optimized slider */}
          <motion.div
            initial={{ x: "-100%" }}
            animate={{ x: 0 }}
            exit={{ x: "-100%" }}
            transition={isMobile ? { duration: 0.25, ease: "easeOut" } : { type: "spring", damping: 25, stiffness: 300 }}
            className="fixed left-0 top-0 h-full w-[280px] md:w-80 z-50 shadow-2xl overflow-hidden"
            style={{
              willChange: "transform",
              paddingTop: "var(--safe-top)",
              paddingBottom: "var(--safe-bottom)",
              boxSizing: "border-box",
            }}
          >
            {/* Background container */}
            <div className="luxury-panel-strong flex h-full flex-col border-r border-[#ead7b5]/12">

              <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(244,234,216,0.045),transparent_45%,rgba(141,74,64,0.06))]" />

              {/* Content wrapper */}
              <div className="relative h-full flex flex-col z-10">
                {/* Header */}
                <div className="border-b border-[#ead7b5]/10 p-5 md:p-6">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#ead7b5]/18 bg-[#15100a] shadow-lg shadow-black/30 md:h-12 md:w-12">
                        {getUserAvatarUrl() ? (
                          <img
                            src={getUserAvatarUrl()}
                            alt={getUserName()}
                            className="h-full w-full rounded-lg object-cover"
                          />
                        ) : (
                          <span className="text-sm font-bold text-[#f4ead8] md:text-base">{getUserInitial()}</span>
                        )}
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-[#f4ead8] md:text-base">
                          {getUserName()}
                        </h3>
                        <p className="text-[10px] text-[#8f8069] md:text-xs">{user?.email || "@traveler"}</p>
                      </div>
                    </div>
                    <button
                      onClick={onClose}
                      className="rounded-lg p-2 transition-all hover:bg-[#f4ead8]/8 active:scale-90"
                      aria-label="Cerrar"
                    >
                      <X className="h-5 w-5 text-[#b7a88f]" />
                    </button>
                  </div>

                  {/* Stats - Simplified */}
                  <div className="grid grid-cols-3 gap-2 mt-5">
                    {[
                      { val: "0", label: t('menu.stats.deptos') },
                      { val: "0", label: t('menu.stats.planes') },
                      { val: "0", label: t('menu.stats.logros') }
                    ].map((stat) => (
                      <div key={stat.label} className="rounded-lg border border-[#ead7b5]/10 bg-[#f4ead8]/5 p-2 text-center">
                        <p className="text-sm font-bold text-[#f4ead8]">{stat.val}</p>
                        <p className="text-[10px] text-[#8f8069]">{stat.label}</p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Menu Items - Optimized transitions */}
                <nav className="luxury-scrollbar flex-1 overflow-y-auto p-3 md:p-4">
                  {menuItems.map((item, index) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.path}
                        onClick={() => handleNavigation(item.path)}
                        className="group mb-1.5 flex h-12 w-full items-center gap-4 rounded-lg px-3 transition-colors hover:bg-[#f4ead8]/7 active:bg-[#f4ead8]/10 md:h-14"
                      >
                        <div className={`flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br ${item.color} opacity-90 shadow-lg transition-opacity group-hover:opacity-100 md:h-10 md:w-10`}>
                          <Icon className="h-4 w-4 text-[#100d09] md:h-5 md:w-5" />
                        </div>
                        <span className="text-sm font-medium text-[#e6d8c1]/82 transition-colors group-hover:text-[#f4ead8] md:text-base">{item.label}</span>
                      </button>
                    );
                  })}
                </nav>

                {/* Footer - Static Premium Card on Mobile */}
                <div className="border-t border-[#ead7b5]/10 p-4 md:p-5">
                  <div className="luxury-primary-button relative cursor-pointer overflow-hidden rounded-lg p-4 transition-transform active:scale-95">
                    <div className="relative flex items-center gap-3">
                      <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-black/14 backdrop-blur-md">
                        <Sparkles className="h-4 w-4 text-[#100d09]" />
                      </div>
                      <div>
                        <p className="text-xs font-bold text-[#100d09] md:text-sm">{t('menu.premium')}</p>
                        <p className="text-[10px] text-[#100d09]/70">{t('menu.premiumFull')}</p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
