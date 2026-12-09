import { Facebook, Instagram, Youtube } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { PaymentLogo, type PaymentBrandId } from './PaymentLogos.tsx';
import type { AppRoute } from './TopNav.tsx';
import { MTILogo } from './TopNav.tsx';

interface FooterProps {
  onNavigate: (route: AppRoute, opts?: { serviceTab?: 'flight' | 'hotel' | 'tour' | 'visa' | 'giftcard' }) => void;
  onOpenChat: () => void;
}

export function Footer({ onNavigate, onOpenChat }: FooterProps) {
  const { settings } = useAuth();
  const paymentBadges: { id: PaymentBrandId; label: string }[] = [
    { id: 'visa', label: 'VISA' },
    { id: 'mastercard', label: 'Mastercard' },
    { id: 'amex', label: 'AMEX' },
    { id: 'bkash', label: 'bKash' },
    { id: 'nagad', label: 'Nagad' },
    { id: 'rocket', label: 'Rocket' },
    { id: 'upay', label: 'upay' },
    { id: 'tap', label: 'Tap' },
    { id: 'nexus', label: 'DBBL Nexus' },
    { id: 'npsb', label: 'NPSB' },
    { id: 'brac', label: 'BRAC Bank' },
    { id: 'ebl', label: 'Eastern Bank' },
  ];

  return (
    <footer className="bg-[#00026E] text-white mt-16">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-12">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-8 pb-10 border-b border-white/15">
          <div>
            <h3 className="text-sm font-bold text-white mb-4">Discover</h3>
            <ul className="space-y-2.5 text-xs text-blue-100/90">
              <li>
                <button type="button" onClick={() => onNavigate('home', { serviceTab: 'flight' })} className="hover:text-[#FCCD03] cursor-pointer">
                  Home
                </button>
              </li>
              {settings.enableTours !== false && (
                <li>
                  <button type="button" onClick={() => onNavigate('home', { serviceTab: 'tour' })} className="hover:text-[#FCCD03] cursor-pointer">
                    Tours &amp; Packages
                  </button>
                </li>
              )}
              {settings.enableVisa !== false && (
                <li>
                  <button type="button" onClick={() => onNavigate('visa')} className="hover:text-[#FCCD03] cursor-pointer">
                    Visa Services
                  </button>
                </li>
              )}
              {settings.enableGiftCards !== false && (
                <li>
                  <button type="button" onClick={() => onNavigate('giftcard')} className="hover:text-[#FCCD03] cursor-pointer">
                    Gift Cards
                  </button>
                </li>
              )}
              <li>
                <button type="button" onClick={() => onNavigate('bookings')} className="hover:text-[#FCCD03] cursor-pointer">
                  My Trips &amp; Bookings
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('payments')} className="hover:text-[#FCCD03] cursor-pointer">
                  Payment History &amp; Receipts
                </button>
              </li>
            </ul>
          </div>

          <div className="lg:col-span-1">
            <h3 className="text-sm font-bold text-white mb-4">Payment Methods</h3>
            <div className="grid grid-cols-3 gap-2">
              {paymentBadges.map((item) => (
                <div
                  key={item.id}
                  title={item.label}
                  className="bg-white rounded-md p-1 flex items-center justify-center shadow-xs hover:scale-[1.03] transition-transform"
                >
                  <PaymentLogo id={item.id} className="h-7 w-full border-0" />
                </div>
              ))}
            </div>
          </div>

          <div>
            <h3 className="text-sm font-bold text-white mb-4">Need Help ?</h3>
            <p className="text-xs text-blue-100/85 leading-relaxed mb-4">
              We&apos;re here for you 24/7! Reach out to us through Live Chat or call anytime, day or night, for the support you need.
            </p>
            <button
              type="button"
              onClick={onOpenChat}
              className="text-xs font-bold text-[#FCCD03] hover:underline cursor-pointer"
            >
              Open Live Chat →
            </button>
          </div>

          <div>
            <h3 className="text-sm font-bold text-white mb-4">Experience Center</h3>
            <ul className="space-y-2 text-xs text-blue-100/85">
              {[
                settings.officeAddress1 || 'Banani Experience Center: Sheltech Ayaan, House 58, Road 6 & 11, Block C, Banani, Dhaka',
                settings.officeAddress2 || 'Motijheel Experience Center: Showroom C, Rupayan Red Crescent Tower, Motijheel, Dhaka',
                settings.officeAddress3 || 'Chattogram Experience Center: 1952 Rise Tower, Golpahar Circle, Mehedibag, Chattogram',
              ].filter(Boolean).map((addr, i) => {
                const [title, ...rest] = addr.split(':');
                return (
                  <li key={i}>
                    {rest.length > 0 ? (
                      <>
                        <strong className="text-white block">{title.trim()}</strong>
                        {rest.join(':').trim()}
                      </>
                    ) : (
                      <span>{addr}</span>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-bold text-white mb-4">Contact</h3>
            <p className="text-xs text-blue-100/90">{settings.supportEmail || 'info@malihatravels.com'}</p>
            <p className="text-xs text-blue-100/90 mt-1 tabular-nums">{settings.supportPhone || '+88 09678 332211'}</p>
            {settings.whatsappNumber && (
              <p className="text-xs text-[#FCCD03] mt-1 tabular-nums">WhatsApp: {settings.whatsappNumber}</p>
            )}
            <div className="flex items-center gap-3 mt-4">
              <a href="#top" aria-label="Facebook" className="h-8 w-8 rounded-full bg-white/15 flex items-center justify-center hover:bg-white/25">
                <Facebook className="h-4 w-4" />
              </a>
              <a href="#top" aria-label="YouTube" className="h-8 w-8 rounded-full bg-white/15 flex items-center justify-center hover:bg-white/25">
                <Youtube className="h-4 w-4" />
              </a>
              <a href="#top" aria-label="Instagram" className="h-8 w-8 rounded-full bg-white/15 flex items-center justify-center hover:bg-white/25">
                <Instagram className="h-4 w-4" />
              </a>
            </div>
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <MTILogo light brandShortName={settings.brandShortName} />
          <p className="text-xs text-blue-200/80">
            © Copyright {new Date().getFullYear()} {settings.companyName || 'Maliha Travels International (MTI)'} All rights reserved.
          </p>
        </div>
      </div>
    </footer>
  );
}
