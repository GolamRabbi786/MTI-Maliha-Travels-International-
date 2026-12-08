import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, FileCheck2, MapPin, ShieldCheck, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { formatUserFacingError } from '../lib/businessLogic.ts';
import { createInquiryDoc } from '../lib/firestoreService.ts';
import { CountryFlag } from './AirlineLogo.tsx';
import { ServiceEmblem } from './BrandEmblems.tsx';
import { VisaCountryCombobox } from './SearchControls.tsx';

interface VisaViewProps {
  initialCountryCode?: string;
  initialVisaType?: string;
  onRequireAuth: () => void;
}

export function VisaView({ initialCountryCode = 'MY', initialVisaType = '', onRequireAuth }: VisaViewProps) {
  const { firebaseUser, userProfile, visaCountries, formatPrice, settings } = useAuth();
  const [selectedCode, setSelectedCode] = useState(initialCountryCode);
  const [visaCategory, setVisaCategory] = useState(initialVisaType);
  const [name, setName] = useState(userProfile?.displayName || '');
  const [phone, setPhone] = useState(userProfile?.phone || '');
  const [email, setEmail] = useState(userProfile?.email || firebaseUser?.email || '');
  const [notes, setNotes] = useState('');
  const [sentId, setSentId] = useState('');
  const [err, setErr] = useState('');
  const [applyModalOpen, setApplyModalOpen] = useState(false);

  useEffect(() => {
    setSelectedCode(initialCountryCode);
  }, [initialCountryCode]);

  useEffect(() => {
    setVisaCategory(initialVisaType);
  }, [initialVisaType]);

  useEffect(() => {
    if (!name && (userProfile?.displayName || firebaseUser?.displayName)) {
      setName(userProfile?.displayName || firebaseUser?.displayName || '');
    }
    if (!phone && userProfile?.phone) setPhone(userProfile.phone);
    if (!email && (userProfile?.email || firebaseUser?.email)) {
      setEmail(userProfile?.email || firebaseUser?.email || '');
    }
  }, [userProfile, firebaseUser, name, phone, email]);

  const selectedVisa = useMemo(
    () =>
      visaCountries.find((v) => v.countryCode.toUpperCase() === selectedCode.toUpperCase()) ??
      visaCountries[0],
    [visaCountries, selectedCode],
  );

  const requirementLines = (selectedVisa?.requirementsSummary || '')
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
  const noteLines = (selectedVisa?.importantNotes || '')
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);

  const handleAssistanceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    if (!firebaseUser) {
      onRequireAuth();
      return;
    }
    if (!firebaseUser.emailVerified) {
      setErr('Please verify your email address in your Profile before submitting a visa inquiry.');
      return;
    }
    try {
      const id = await createInquiryDoc({
        userId: firebaseUser.uid,
        inquiryType: 'visa_assistance',
        name: name.trim() || userProfile?.displayName || 'Applicant',
        email: email.trim() || firebaseUser.email || 'applicant@malihatravels.com',
        phone: phone.trim(),
        countryOrDestination: `${selectedVisa?.countryName || selectedCode} (${visaCategory || selectedVisa?.visaType || 'Tourist'})`,
        message: notes.trim() || 'Requesting visa application consultation & document checklist verification.',
      });
      setSentId(id);
      setApplyModalOpen(false);
    } catch (error) {
      setErr(formatUserFacingError(error, 'Unable to submit visa request.'));
    }
  };

  return (
    <div className="bg-[#F5F7FA] min-h-screen pb-14">
      {/* World Map Hero matching screenshot v5_01 */}
      <section className="relative h-64 sm:h-72 overflow-hidden bg-[#00026E]">
        <img
          src="/src/assets/images/visa_world_map_1796659113600.jpg"
          alt="MTI Visa World Map"
          className="h-full w-full object-cover opacity-55"
          referrerPolicy="no-referrer"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#00026E]/60 to-[#00026E]/85 flex flex-col justify-center">
          <div className="max-w-[1140px] mx-auto w-full px-4 sm:px-6 text-white">
            <div className="inline-flex items-center gap-3">
              <ServiceEmblem id="visa" active size="lg" className="bg-white/15" />
              <h1 className="text-2xl sm:text-3xl font-extrabold">Visa Requirements &amp; Online Assistance</h1>
            </div>
            <p className="text-xs sm:text-sm text-blue-100 mt-1.5">
              Check embassy processing times, required documents, and start your application with {settings.companyName || 'Maliha Travels International (MTI)'} specialists.
            </p>
            <div className="mt-5 max-w-2xl rounded-2xl bg-[#00026E]/65 backdrop-blur-md border border-white/20 p-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shadow-2xl">
              <VisaCountryCombobox
                value={selectedCode}
                onChange={(code) => setSelectedCode(code)}
                visaCountries={visaCountries}
                formatPrice={formatPrice}
                label="Desired Destination Country"
                variant="header"
                className="flex-1"
              />
              <button
                type="button"
                onClick={() => setApplyModalOpen(true)}
                className="mti-cta-sheen rounded-xl bg-[#FCCD03] hover:bg-[#eec100] px-6 py-3 text-xs font-extrabold text-[#00026E] whitespace-nowrap shrink-0 cursor-pointer"
              >
                Start Visa Application
              </button>
            </div>
          </div>
        </div>
      </section>

      {selectedVisa && (
        <div className="max-w-[1140px] mx-auto px-4 sm:px-6 mt-8 grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 space-y-5">
            {/* Click Here Callout */}
            <div className="rounded-xl bg-white border border-slate-200 p-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-extrabold text-[#00026E] flex items-center gap-2 flex-wrap">
                  <CountryFlag
                    countryCode={selectedVisa.countryCode}
                    countryName={selectedVisa.countryName}
                    size="md"
                  />
                  <span>Click Here to Start your {selectedVisa.countryName} Visa Application</span>
                </h2>
                <p className="text-xs text-slate-600 mt-1">
                  Apply online through {settings.companyName || 'Maliha Travels International (MTI)'} and submit documents to our Banani, Motijheel, or Chattogram Experience Centers.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setApplyModalOpen(true)}
                className="mti-cta-sheen rounded-lg bg-[#00026E] px-4 py-2 text-xs font-bold text-white cursor-pointer"
              >
                Apply Online
              </button>
            </div>

            {/* Summary */}
            <div className="rounded-xl bg-white border border-slate-200 p-5 space-y-3">
              <h3 className="text-base font-extrabold text-[#00026E]">Summary</h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="rounded-lg bg-[#F5F7FA] p-3">
                  <span className="text-slate-400 block">Visa Type</span>
                  <strong className="text-[#00026E]">{visaCategory || selectedVisa.visaType}</strong>
                </div>
                <div className="rounded-lg bg-[#F5F7FA] p-3">
                  <span className="text-slate-400 block">Processing Time</span>
                  <strong className="text-[#00026E]">{selectedVisa.processingTime}</strong>
                </div>
                <div className="rounded-lg bg-[#F5F7FA] p-3">
                  <span className="text-slate-400 block">{settings.brandShortName || 'MTI'} Processing Fee</span>
                  <strong className="text-[#00026E] tabular-nums">
                    {formatPrice(selectedVisa.processingFee, selectedVisa.currency)}
                  </strong>
                </div>
              </div>
              <div className="pt-2 text-xs text-slate-600 space-y-1">
                <p className="font-bold text-[#00026E]">Experience Centers:</p>
                {[
                  settings.officeAddress1 || 'Banani Experience Center: Sheltech Ayaan, House 58, Road 6 & 11, Block C, Banani, Dhaka',
                  settings.officeAddress2 || 'Motijheel Experience Center: Showroom C, Rupayan Red Crescent Tower, Dhaka 1000',
                  settings.officeAddress3 || 'Chattogram Experience Center: 1952 Rise Tower, Golpahar Circle, Chattogram',
                ].filter(Boolean).map((addr, idx) => (
                  <p key={idx} className="flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0" /> {addr}
                  </p>
                ))}
              </div>
            </div>

            {/* Important Notes */}
            <div className="rounded-xl bg-white border border-slate-200 p-5 space-y-2.5">
              <h3 className="text-base font-extrabold text-[#00026E]">Important Notes</h3>
              <ul className="space-y-1.5 text-xs text-slate-700 list-disc pl-5">
                {noteLines.map((n, idx) => (
                  <li key={idx}>{n}</li>
                ))}
              </ul>
            </div>

            {/* Documents Needed */}
            <div className="rounded-xl bg-white border border-slate-200 p-5 space-y-3">
              <h3 className="text-base font-extrabold text-[#00026E]">Documents Needed</h3>
              <div className="space-y-3 text-xs text-slate-700">
                {requirementLines.map((line, idx) => (
                  <div key={idx} className="rounded-lg bg-[#F5F7FA] border border-slate-200/80 p-3.5 leading-relaxed">
                    {line}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right Sticky Visa Assistance Form */}
          <aside className="lg:col-span-4">
            <div className="sticky top-20 rounded-xl bg-white border border-slate-200 p-5 space-y-4 shadow-sm">
              <div className="flex items-center gap-2 text-[#00026E]">
                <FileCheck2 className="h-5 w-5 text-[#FCCD03]" />
                <h3 className="text-base font-extrabold">Request Visa Assistance</h3>
              </div>
              <p className="text-xs text-slate-500">
                Please share your contact information. Our visa team will get in touch shortly.
              </p>

              {sentId && (
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-900 flex items-start gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>Request logged ({sentId})! Our visa advisor will contact you soon.</span>
                </div>
              )}

              {err && <div className="rounded bg-rose-50 p-2 text-xs text-rose-700">{err}</div>}

              <form onSubmit={handleAssistanceSubmit} className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Name</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Enter your name"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Phone Number</label>
                  <input
                    type="text"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+880 1XXX XXXXXX"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Email Address</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="someone@example.com"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full rounded-xl bg-[#FCCD03] hover:bg-[#eec100] py-2.5 text-sm font-extrabold text-[#00026E] cursor-pointer"
                >
                  Submit
                </button>
              </form>
            </div>
          </aside>
        </div>
      )}

      {applyModalOpen && selectedVisa && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4" onClick={() => setApplyModalOpen(false)}>
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl relative" onClick={(e) => e.stopPropagation()}>
            <button type="button" onClick={() => setApplyModalOpen(false)} className="absolute right-4 top-4 text-slate-400 cursor-pointer"><X className="h-5 w-5" /></button>
            <h3 className="text-lg font-extrabold text-[#00026E]">
              Start {selectedVisa.countryName} Visa File
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              Processing fee: {formatPrice(selectedVisa.processingFee, selectedVisa.currency)} · {selectedVisa.processingTime}
            </p>
            <form onSubmit={handleAssistanceSubmit} className="mt-4 space-y-3">
              <input type="text" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Passport Full Name" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
              <input type="text" required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone (+880...)" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email Address" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
              <textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Profession (Job Holder / Business / Student) & planned travel date" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
              <button type="submit" className="w-full rounded-xl bg-[#00026E] py-2.5 text-xs font-extrabold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer">
                <ShieldCheck className="h-4 w-4 text-[#FCCD03]" /> Submit Application Request
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
