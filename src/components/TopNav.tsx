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
  Receipt,
  ShieldCheck,
  Star,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { MTIAirlineLogo, ServiceEmblem, type ServiceEmblemId } from './BrandEmblems.tsx';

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
  | 'payments'
  | 'profile'
  | 'bookings'
  | 'saved'
  | 'reviews'
  | 'staff'
  | 'manager'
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
  headerResponsive = false,
  brandShortName = 'MTI',
}: {
  light?: boolean;
  compact?: boolean;
  headerResponsive?: boolean;
  brandShortName?: string;
}) {
  return (
    <MTIAirlineLogo
      light={light}
      compact={compact}
      headerResponsive={headerResponsive}
      brandShortName={brandShortName}
    />
  );
}

export function TopNav({
  activeRoute,
  activeServiceTab,
  onNavigate,
  onOpenChat,
  onOpenAuth,
}: TopNavProps) {
  const { firebaseUser, userProfile, isAdmin, isManager, isStaff, currency, setCurrency, settings, signOut } =
    useAuth();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const allNavTabs: {
    id: ServiceEmblemId;
    label: string;
    targetRoute: AppRoute;
    enabled: boolean;
  }[] = [
    { id: 'flight', label: 'Flight', targetRoute: 'home', enabled: settings.enableFlights !== false },
    { id: 'hotel', label: 'Hotel', targetRoute: 'home', enabled: settings.enableHotels !== false },
    { id: 'tour', label: 'Tour', targetRoute: 'home', enabled: settings.enableTours !== false },
    { id: 'visa', label: 'Visa', targetRoute: 'visa', enabled: settings.enableVisa !== false },
    { id: 'giftcard', label: 'Gift Card', targetRoute: 'giftcard', enabled: settings.enableGiftCards !== false },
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
        <div className="max-w-[1280px] mx-auto px-3 sm:px-5 xl:px-6 h-16 flex items-center justify-between gap-2 lg:gap-3">
          <button
            type="button"
            onClick={() => onNavigate('home', { serviceTab: 'flight' })}
            className="shrink-0 focus:outline-none cursor-pointer"
            aria-label="Maliha Travels International Home"
          >
            <MTILogo headerResponsive brandShortName={settings.brandShortName} />
          </button>

          <nav className="hidden md:flex items-center gap-0.5 lg:gap-1 xl:gap-2 min-w-0" aria-label="Travel Services">
            {navTabs.map((tab) => {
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
                  className={`group flex items-center gap-1.5 xl:gap-2 px-2 lg:px-2.5 xl:px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer border-b-2 ${
                    active
                      ? 'text-[#00026E] border-[#FCCD03] bg-[#00026E]/4'
                      : 'text-slate-600 border-transparent hover:text-[#00026E] hover:bg-slate-50'
                  }`}
                >
                  <ServiceEmblem id={tab.id} active={active} size="sm" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2 xl:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setCurrency(currency === 'BDT' ? 'USD' : 'BDT')}
              className="hidden sm:inline-flex items-center gap-1 px-2 py-1.5 rounded-md border border-slate-200 text-xs font-bold text-[#00026E] hover:bg-slate-50 cursor-pointer"
              title="Switch Currency"
            >
              <Globe2 className="h-3.5 w-3.5 text-slate-500" />
              <span>{currency}</span>
            </button>

            <button
              type="button"
              onClick={onOpenChat}
              aria-label="Live Support Chat"
              className="inline-flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-xs font-semibold text-[#00026E] hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <MessageSquare className="h-4 w-4 text-[#00026E]" />
              <span className="hidden xl:inline">Chat</span>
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
                <span className="hidden xl:inline max-w-[100px] truncate">
                  {userProfile?.displayName || 'Account'}
                </span>
              </button>
            ) : (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onOpenAuth('signin')}
                  className="rounded-lg bg-[#00026E] hover:bg-[#081B4B] px-3 sm:px-3.5 py-1.5 sm:py-2 text-xs font-bold text-white whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAuth('signup')}
                  className="hidden lg:inline-flex rounded-lg bg-[#FCCD03] hover:bg-[#eec100] px-3.5 py-2 text-xs font-bold text-[#00026E] whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                >
                  Sign Up
                </button>
              </div>
            )}

            {isAdmin && (
              <button
                type="button"
                onClick={() => onNavigate('admin')}
                className={`hidden lg:inline-flex items-center gap-1.5 rounded-lg px-2.5 xl:px-3 py-2 text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                  activeRoute === 'admin'
                    ? 'bg-[#FCCD03] text-[#00026E]'
                    : 'bg-slate-100 text-[#00026E] hover:bg-slate-200'
                }`}
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Admin Panel</span>
              </button>
            )}

            {!isAdmin && isManager && (
              <button
                type="button"
                onClick={() => onNavigate('manager')}
                className={`hidden lg:inline-flex items-center gap-1.5 rounded-lg px-2.5 xl:px-3 py-2 text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                  activeRoute === 'manager'
                    ? 'bg-[#FCCD03] text-[#00026E]'
                    : 'bg-slate-100 text-[#00026E] hover:bg-slate-200'
                }`}
              >
                <Briefcase className="h-3.5 w-3.5" />
                <span>Manager Portal</span>
              </button>
            )}

            {!isAdmin && !isManager && isStaff && (
              <button
                type="button"
                onClick={() => onNavigate('staff')}
                className={`hidden lg:inline-flex items-center gap-1.5 rounded-lg px-2.5 xl:px-3 py-2 text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                  activeRoute === 'staff'
                    ? 'bg-[#FCCD03] text-[#00026E]'
                    : 'bg-slate-100 text-[#00026E] hover:bg-slate-200'
                }`}
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Staff Desk</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setDrawerOpen((v) => !v)}
              className="p-2 rounded-lg text-[#00026E] hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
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
                        className="group flex items-center gap-2.5 hover:text-blue-700 cursor-pointer"
                      >
                        <ServiceEmblem id="flight" size="sm" /> Flight
                      </button>
                    </li>
                  )}
                  {settings.enableHotels !== false && (
                    <li>
                      <button
                        type="button"
                        onClick={() => { setDrawerOpen(false); onNavigate('home', { serviceTab: 'hotel' }); }}
                        className="group flex items-center gap-2.5 hover:text-blue-700 cursor-pointer"
                      >
                        <ServiceEmblem id="hotel" size="sm" /> Hotel
                      </button>
                    </li>
                  )}
                  {settings.enableTours !== false && (
                    <li>
                      <button
                        type="button"
                        onClick={() => { setDrawerOpen(false); onNavigate('home', { serviceTab: 'tour' }); }}
                        className="group flex items-center gap-2.5 hover:text-blue-700 cursor-pointer"
                      >
                        <ServiceEmblem id="tour" size="sm" /> Tour
                      </button>
                    </li>
                  )}
                  {settings.enableVisa !== false && (
                    <li>
                      <button
                        type="button"
                        onClick={() => { setDrawerOpen(false); onNavigate('visa'); }}
                        className="group flex items-center gap-2.5 hover:text-blue-700 cursor-pointer"
                      >
                        <ServiceEmblem id="visa" size="sm" /> Visa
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
                        className="group flex items-center gap-2.5 hover:text-blue-700 cursor-pointer"
                      >
                        <ServiceEmblem id="giftcard" size="sm" /> Gift Card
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
                      <Briefcase className="h-4 w-4 text-slate-500" /> My Trips &amp; Bookings
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => { setDrawerOpen(false); onNavigate('payments'); }}
                      className="flex items-center gap-2.5 hover:text-blue-700 cursor-pointer"
                    >
                      <Receipt className="h-4 w-4 text-slate-500" /> Payment History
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
                  {isAdmin && (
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
                  {isManager && (
                    <li>
                      <button
                        type="button"
                        onClick={() => { setDrawerOpen(false); onNavigate('manager'); }}
                        className="flex items-center gap-2.5 text-indigo-700 font-bold cursor-pointer"
                      >
                        <Briefcase className="h-4 w-4" /> Operations Manager Portal
                      </button>
                    </li>
                  )}
                  {isStaff && (
                    <li>
                      <button
                        type="button"
                        onClick={() => { setDrawerOpen(false); onNavigate('staff'); }}
                        className="flex items-center gap-2.5 text-teal-700 font-bold cursor-pointer"
                      >
                        <ShieldCheck className="h-4 w-4" /> Ticketing Staff Desk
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
