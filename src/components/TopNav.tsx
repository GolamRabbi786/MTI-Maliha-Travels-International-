import { useState } from 'react';
import {
  Award,
  BedDouble,
  Bookmark,
  Briefcase,
  CreditCard,
  FileCheck2,
  Gift,
  Globe2,
  Map as MapIcon,
  Menu,
  MessageSquare,
  Plane,
  ShieldCheck,
  Star,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';

export type AppRoute =
  | 'home'
  | 'flights'
  | 'flight_checkout'
  | 'hotels'
  | 'hotel_details'
  | 'hotel_checkout'
  | 'tours'
  | 'tour_details'
  | 'visa'
  | 'giftcard'
  | 'payment'
  | 'profile'
  | 'bookings'
  | 'saved'
  | 'reviews'
  | 'admin';

export type ProfileSection = 'personal' | 'travelers' | 'settings';

interface TopNavProps {
  activeRoute: AppRoute;
  activeServiceTab: 'flight' | 'hotel' | 'tour' | 'visa' | 'giftcard';
  onNavigate: (route: AppRoute, opts?: { serviceTab?: 'flight' | 'hotel' | 'tour' | 'visa' | 'giftcard'; profileSection?: ProfileSection }) => void;
  onOpenChat: () => void;
  onOpenAuth: (mode?: 'signin' | 'signup') => void;
}

export function MTILogo({
  light = false,
  compact = false,
  brandShortName = 'MTI',
}: {
  light?: boolean;
  compact?: boolean;
  brandShortName?: string;
}) {
  const uidPrefix = light ? 'mtiLight' : 'mtiDark';
  return (
    <span className="inline-flex items-center gap-2.5 select-none group">
      <svg
        className="h-10 w-10 shrink-0 drop-shadow-xs transition-transform duration-200 group-hover:scale-[1.03]"
        viewBox="0 0 48 48"
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`${uidPrefix}Shield`} x1="4" y1="4" x2="44" y2="44" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={light ? '#1E3A8A' : '#00026E'} />
            <stop offset="55%" stopColor={light ? '#0F172A' : '#0A1C88'} />
            <stop offset="100%" stopColor={light ? '#172554' : '#06115E'} />
          </linearGradient>
          <linearGradient id={`${uidPrefix}Gold`} x1="10" y1="8" x2="38" y2="38" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFF08A" />
            <stop offset="50%" stopColor="#FCCD03" />
            <stop offset="100%" stopColor="#D97706" />
          </linearGradient>
        </defs>

        {/* Diamond-cut Outer Emblem Badge */}
        <rect
          x="3"
          y="3"
          width="42"
          height="42"
          rx="13"
          fill={light ? 'rgba(255,255,255,0.1)' : `url(#${uidPrefix}Shield)`}
          stroke={`url(#${uidPrefix}Gold)`}
          strokeWidth="1.6"
        />

        {/* Inner Meridian Arc */}
        <circle
          cx="24"
          cy="24"
          r="15"
          stroke={light ? 'rgba(255,255,255,0.2)' : 'rgba(252,205,3,0.22)'}
          strokeWidth="1"
        />
        <path
          d="M12 31C16.2 35.4 23.4 37.2 30.2 34.4C35.8 32.1 38.8 26.6 38.6 20.5"
          stroke={`url(#${uidPrefix}Gold)`}
          strokeWidth="1.6"
          strokeLinecap="round"
        />

        {/* Stylized M Crest + Ascending Widebody Wing */}
        <path
          d="M12.5 29.5L17.8 18.5L22.2 24.8L27.5 16.5L35.2 13.2L30.8 20.6L26.5 29.2L22.2 28.1L17.4 24.4L15.1 29.5H12.5Z"
          fill={`url(#${uidPrefix}Gold)`}
        />
        {/* Crisp Aviation Fuselage Contrail */}
        <path
          d="M13 24.5C19.5 22.8 27.2 19.2 35.8 12.6L37.4 14.1C30.4 20.8 22.5 25.1 14.8 26.9L13 24.5Z"
          fill="#FFFFFF"
        />
        <circle cx="37.2" cy="12.3" r="1.6" fill="#FCCD03" />
      </svg>

      <span className="flex flex-col text-left leading-none">
        <span className="inline-flex items-center gap-1.5">
          <span
            className={`font-['Plus_Jakarta_Sans'] text-[16px] sm:text-[18px] font-extrabold tracking-tight ${
              light ? 'text-white' : 'text-[#00026E]'
            }`}
          >
            Maliha Travels
          </span>
          <span
            className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] font-black tracking-wider border ${
              light
                ? 'bg-[#FCCD03] text-[#00026E] border-[#FFE875]'
                : 'bg-[#00026E] text-[#FCCD03] border-[#00026E]'
            }`}
          >
            {brandShortName || 'MTI'}
          </span>
        </span>
        {!compact && (
          <span
            className={`mt-1 text-[9px] font-extrabold uppercase tracking-[0.23em] ${
              light ? 'text-[#FCCD03]' : 'text-amber-600'
            }`}
          >
            International
          </span>
        )}
      </span>
    </span>
  );
}

export function TopNav({
  activeRoute,
  activeServiceTab,
  onNavigate,
  onOpenChat,
  onOpenAuth,
}: TopNavProps) {
  const { firebaseUser, userProfile, isStaffOrAdmin, currency, setCurrency, settings, signOut } =
    useAuth();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const allNavTabs: {
    id: 'flight' | 'hotel' | 'tour' | 'visa' | 'giftcard';
    label: string;
    icon: typeof Plane;
    targetRoute: AppRoute;
    enabled: boolean;
  }[] = [
    { id: 'flight', label: 'Flight', icon: Plane, targetRoute: 'home', enabled: settings.enableFlights !== false },
    { id: 'hotel', label: 'Hotel', icon: BedDouble, targetRoute: 'home', enabled: settings.enableHotels !== false },
    { id: 'tour', label: 'Tour', icon: MapIcon, targetRoute: 'home', enabled: settings.enableTours !== false },
    { id: 'visa', label: 'Visa', icon: FileCheck2, targetRoute: 'visa', enabled: settings.enableVisa !== false },
    { id: 'giftcard', label: 'Gift Card', icon: Gift, targetRoute: 'giftcard', enabled: settings.enableGiftCards !== false },
  ];
  const navTabs = allNavTabs.filter((t) => t.enabled);

  const isServiceActive = (id: string) => {
    if (id === 'visa') return activeRoute === 'visa';
    if (id === 'giftcard') return activeRoute === 'giftcard';
    if (id === 'flight') return activeRoute === 'flights' || activeRoute === 'flight_checkout' || (activeRoute === 'home' && activeServiceTab === 'flight');
    if (id === 'hotel') return activeRoute === 'hotels' || activeRoute === 'hotel_details' || activeRoute === 'hotel_checkout' || (activeRoute === 'home' && activeServiceTab === 'hotel');
    if (id === 'tour') return activeRoute === 'tours' || activeRoute === 'tour_details' || (activeRoute === 'home' && activeServiceTab === 'tour');
    return false;
  };

  const initials = (userProfile?.displayName || firebaseUser?.email || 'MT')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <>
      {settings.announcementBanner && (
        <div className="bg-[#00026E] text-white text-xs font-medium py-1.5 px-4 text-center">
          <span>{settings.announcementBanner}</span>
        </div>
      )}

      <header className="sticky top-0 z-40 bg-white border-b border-slate-200/80 shadow-[0_1px_4px_rgba(0,2,110,0.04)]">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => onNavigate('home', { serviceTab: 'flight' })}
            className="shrink-0 focus:outline-none cursor-pointer"
            aria-label="Maliha Travels International Home"
          >
            <MTILogo brandShortName={settings.brandShortName} />
          </button>

          <nav className="hidden md:flex items-center gap-1" aria-label="Travel Services">
            {navTabs.map((tab) => {
              const Icon = tab.icon;
              const active = isServiceActive(tab.id);
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    if (tab.id === 'visa') onNavigate('visa');
                    else if (tab.id === 'giftcard') onNavigate('giftcard');
                    else onNavigate('home', { serviceTab: tab.id });
                  }}
                  className={`flex flex-col items-center justify-center px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'text-[#00026E] border-b-2 border-[#FCCD03]'
                      : 'text-slate-600 hover:text-[#00026E] hover:bg-slate-50'
                  }`}
                >
                  <Icon className={`h-4 w-4 mb-0.5 ${active ? 'text-[#00026E]' : 'text-slate-500'}`} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setCurrency(currency === 'BDT' ? 'USD' : 'BDT')}
              className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 text-xs font-bold text-[#00026E] hover:bg-slate-50 cursor-pointer"
              title="Switch Currency"
            >
              <Globe2 className="h-3.5 w-3.5 text-slate-500" />
              <span>{currency}</span>
            </button>

            <button
              type="button"
              onClick={onOpenChat}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#00026E] hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <MessageSquare className="h-4 w-4 text-[#00026E]" />
              <span className="hidden sm:inline">Chat</span>
            </button>

            {firebaseUser ? (
              <button
                type="button"
                onClick={() => onNavigate('profile', { profileSection: 'personal' })}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-[#00026E] hover:bg-slate-100 cursor-pointer"
              >
                <span className="h-6 w-6 rounded-full bg-[#00026E] text-[#FCCD03] flex items-center justify-center text-[11px] font-bold">
                  {initials}
                </span>
                <span className="hidden sm:inline max-w-[110px] truncate">
                  {userProfile?.displayName || 'Account'}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onOpenAuth('signin')}
                className="rounded-lg bg-[#00026E] hover:bg-[#081B4B] px-3 sm:px-4 py-1.5 sm:py-2 text-xs font-bold text-white whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                Sign In
              </button>
            )}

            {isStaffOrAdmin && (
              <button
                type="button"
                onClick={() => onNavigate('admin')}
                className={`hidden lg:inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition-colors cursor-pointer ${
                  activeRoute === 'admin'
                    ? 'bg-[#FCCD03] text-[#00026E]'
                    : 'bg-slate-100 text-[#00026E] hover:bg-slate-200'
                }`}
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Admin Panel</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setDrawerOpen((v) => !v)}
              className="p-2 rounded-lg text-[#00026E] hover:bg-slate-100 transition-colors cursor-pointer"
              aria-label="Open menu drawer"
            >
              {drawerOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>
      </header>

      {/* MTI Mega Menu Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/30 backdrop-blur-[1px]" onClick={() => setDrawerOpen(false)}>
          <div
            className="bg-white border-b border-slate-200 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="max-w-[1280px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between border-b border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  onNavigate('home', { serviceTab: 'flight' });
                }}
                className="cursor-pointer"
              >
                <MTILogo brandShortName={settings.brandShortName} />
              </button>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setCurrency(currency === 'BDT' ? 'USD' : 'BDT')}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 text-xs font-bold text-[#00026E] cursor-pointer"
                >
                  <Globe2 className="h-3.5 w-3.5" />
                  <span>Currency: {currency}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
                  aria-label="Close menu"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-6">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">Travel</p>
                <ul className="space-y-2.5 text-sm font-medium text-[#00026E]">
                  {settings.enableFlights !== false && (
                    <li>
                      <button
                        type="button"
                        onClick={() => { setDrawerOpen(false); onNavigate('home', { serviceTab: 'flight' }); }}
                        className="flex items-center gap-2.5 hover:text-blue-700 cursor-pointer"
                      >
                        <Plane className="h-4 w-4 text-slate-500" /> Flight
                      </button>
                    </li>
                  )}
                  {settings.enableHotels !== false && (
                    <li>
                      <button
                        type="button"
                        onClick={() => { setDrawerOpen(false); onNavigate('home', { serviceTab: 'hotel' }); }}
                        className="flex items-center gap-2.5 hover:text-blue-700 cursor-pointer"
                      >
                        <BedDouble className="h-4 w-4 text-slate-500" /> Hotel
                      </button>
                    </li>
                  )}
                  {settings.enableTours !== false && (
                    <li>
                      <button
                        type="button"
                        onClick={() => { setDrawerOpen(false); onNavigate('home', { serviceTab: 'tour' }); }}
                        className="flex items-center gap-2.5 hover:text-blue-700 cursor-pointer"
                      >
                        <MapIcon className="h-4 w-4 text-slate-500" /> Tour
                      </button>
                    </li>
                  )}
                  {settings.enableVisa !== false && (
                    <li>
                      <button
                        type="button"
                        onClick={() => { setDrawerOpen(false); onNavigate('visa'); }}
                        className="flex items-center gap-2.5 hover:text-blue-700 cursor-pointer"
                      >
                        <FileCheck2 className="h-4 w-4 text-slate-500" /> Visa
                      </button>
                    </li>
                  )}
                </ul>
              </div>

              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">Extras</p>
                <ul className="space-y-2.5 text-sm font-medium text-[#00026E]">
                  {settings.enableGiftCards !== false && (
                    <li>
                      <button
                        type="button"
                        onClick={() => { setDrawerOpen(false); onNavigate('giftcard'); }}
                        className="flex items-center gap-2.5 hover:text-blue-700 cursor-pointer"
                      >
                        <Gift className="h-4 w-4 text-slate-500" /> Gift Card
                      </button>
                    </li>
                  )}
                  <li>
                    <button
                      type="button"
                      onClick={() => { setDrawerOpen(false); onOpenChat(); }}
                      className="flex items-center gap-2.5 hover:text-blue-700 cursor-pointer"
                    >
                      <MessageSquare className="h-4 w-4 text-slate-500" /> Live Support Chat
                    </button>
                  </li>
                </ul>
              </div>

              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">Rewards</p>
                <ul className="space-y-2.5 text-sm font-medium text-[#00026E]">
                  <li>
                    <button
                      type="button"
                      onClick={() => {
                        setDrawerOpen(false);
                        if (firebaseUser) onNavigate('profile', { profileSection: 'personal' });
                        else onOpenAuth('signin');
                      }}
                      className="flex items-center gap-2.5 hover:text-blue-700 cursor-pointer"
                    >
                      <Award className="h-4 w-4 text-[#FCCD03]" /> Club Limitless
                    </button>
                  </li>
                </ul>
              </div>

              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">Account</p>
                <ul className="space-y-2.5 text-sm font-medium text-[#00026E]">
                  <li>
                    <button
                      type="button"
                      onClick={() => { setDrawerOpen(false); onNavigate('bookings'); }}
                      className="flex items-center gap-2.5 hover:text-blue-700 cursor-pointer"
                    >
                      <Briefcase className="h-4 w-4 text-slate-500" /> Bookings
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => { setDrawerOpen(false); onNavigate('saved'); }}
                      className="flex items-center gap-2.5 hover:text-blue-700 cursor-pointer"
                    >
                      <Bookmark className="h-4 w-4 text-slate-500" /> Saved
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => { setDrawerOpen(false); onNavigate('reviews'); }}
                      className="flex items-center gap-2.5 hover:text-blue-700 cursor-pointer"
                    >
                      <Star className="h-4 w-4 text-slate-500" /> My Reviews
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => { setDrawerOpen(false); onNavigate('profile', { profileSection: 'personal' }); }}
                      className="flex items-center gap-2.5 hover:text-blue-700 cursor-pointer"
                    >
                      <UserIcon className="h-4 w-4 text-slate-500" /> Profile
                    </button>
                  </li>
                  {isStaffOrAdmin && (
                    <li>
                      <button
                        type="button"
                        onClick={() => { setDrawerOpen(false); onNavigate('admin'); }}
                        className="flex items-center gap-2.5 text-blue-700 font-bold cursor-pointer"
                      >
                        <ShieldCheck className="h-4 w-4" /> Business Admin Panel
                      </button>
                    </li>
                  )}
                </ul>
              </div>

              {/* Account card */}
              <div className="rounded-xl bg-[#F5F7FA] border border-slate-200 p-4 flex flex-col justify-between">
                {firebaseUser ? (
                  <>
                    <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="h-9 w-9 rounded-full bg-[#00026E] text-white flex items-center justify-center text-xs font-bold shrink-0">
                          {initials}
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#00026E] truncate">
                            {userProfile?.displayName || 'Traveler'}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate">{userProfile?.email}</p>
                        </div>
                      </div>
                      <span className="text-[11px] font-bold text-amber-700 bg-amber-100 px-2 py-0.5 rounded">
                        {userProfile?.loyaltyTier || 'Bronze'}
                      </span>
                    </div>
                    <div className="pt-3 flex items-center justify-between gap-2">
                      <span className="text-xs text-slate-600 tabular-nums">
                        {userProfile?.loyaltyPoints ?? 120} pts
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setDrawerOpen(false);
                          void signOut();
                        }}
                        className="text-xs font-bold text-rose-600 hover:underline cursor-pointer"
                      >
                        Log Out
                      </button>
                    </div>
                  </>
                ) : (
                  <div>
                    <p className="text-sm font-bold text-[#00026E]">Welcome to {settings.companyName || 'Maliha Travels International (MTI)'}</p>
                    <p className="text-xs text-slate-500 mt-1">
                      Sign in to unlock Club Limitless points, saved travelers, and instant e-tickets.
                    </p>
                    <div className="mt-4 flex gap-2">
                      <button
                        type="button"
                        onClick={() => { setDrawerOpen(false); onOpenAuth('signin'); }}
                        className="flex-1 rounded-lg bg-[#FCCD03] py-2 text-xs font-bold text-[#00026E] cursor-pointer"
                      >
                        Sign In
                      </button>
                      <button
                        type="button"
                        onClick={() => { setDrawerOpen(false); onOpenAuth('signup'); }}
                        className="flex-1 rounded-lg border border-[#00026E] py-2 text-xs font-bold text-[#00026E] cursor-pointer"
                      >
                        Sign Up
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
