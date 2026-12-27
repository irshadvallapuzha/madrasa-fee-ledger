import React, { useState, useEffect, useRef } from 'react';
import { useMadrasa } from '../context/MadrasaContext';
import { compressImageFileToDataUrl } from '../utils/imageUtils';
import {
  Building2,
  Camera,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  MapPin,
} from 'lucide-react';

export const InstitutionProfileForm: React.FC = () => {
  const { institutionProfile, updateInstitutionProfile, isCloudAdmin } = useMadrasa();

  const [institutionName, setInstitutionName] = useState(institutionProfile.institutionName);
  const [regNo, setRegNo] = useState(institutionProfile.regNo);
  const [place, setPlace] = useState(institutionProfile.place);
  const [address, setAddress] = useState(institutionProfile.address);
  const [subtitle, setSubtitle] = useState(institutionProfile.subtitle || '');
  const [logoUrl, setLogoUrl] = useState<string | null>(institutionProfile.logoUrl || null);

  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; msg: string } | null>(
    null
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setInstitutionName(institutionProfile.institutionName);
    setRegNo(institutionProfile.regNo);
    setPlace(institutionProfile.place);
    setAddress(institutionProfile.address);
    setSubtitle(institutionProfile.subtitle || '');
    setLogoUrl(institutionProfile.logoUrl || null);
  }, [institutionProfile]);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setStatusMsg(null);
    setUploadingPhoto(true);
    try {
      const dataUrl = await compressImageFileToDataUrl(file, {
        maxDim: 240,
        maxLength: 170000,
      });
      setLogoUrl(dataUrl);
    } catch (err: any) {
      setStatusMsg({
        type: 'error',
        msg: err?.message || 'Could not process selected photo.',
      });
    } finally {
      setUploadingPhoto(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isCloudAdmin) return;
    setStatusMsg(null);
    setSaving(true);
    const res = await updateInstitutionProfile({
      institutionName,
      regNo,
      place,
      address,
      subtitle,
      logoUrl,
    });
    setSaving(false);
    setStatusMsg({
      type: res.success ? 'success' : 'error',
      msg: res.message,
    });
  };

  return (
    <form
      onSubmit={handleSave}
      className="p-3.5 sm:p-4 bg-emerald-50/60 border border-emerald-200 rounded-2xl space-y-3 text-xs"
    >
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-emerald-200">
        <div className="flex items-center gap-2">
          <Building2 className="w-4 h-4 text-emerald-700" />
          <div>
            <h4 className="font-bold text-slate-900 text-sm">
              Institution Name, Logo &amp; Address
            </h4>
            <p className="text-[10px] text-slate-600">
              Updates across the Header, Footer, Receipts &amp; Printed Statements on all devices
            </p>
          </div>
        </div>
      </div>

      {statusMsg && (
        <div
          className={`p-2.5 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
            statusMsg.type === 'success'
              ? 'bg-white border-emerald-300 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {statusMsg.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-red-600 flex-shrink-0" />
          )}
          <span>{statusMsg.msg}</span>
        </div>
      )}

      {/* Institution Logo / Photo */}
      <div className="flex items-center gap-3 p-2.5 bg-white border border-emerald-200 rounded-xl">
        <div className="w-14 h-14 rounded-full bg-slate-950 border border-emerald-400/50 flex items-center justify-center overflow-hidden flex-shrink-0 shadow-sm">
          <img
            src={logoUrl || './icon-160.webp?v=4'}
            alt="Institution Logo"
            width={56}
            height={56}
            decoding="async"
            className="w-full h-full rounded-full object-cover"
          />
        </div>
        <div className="flex-1 min-w-0 space-y-1.5">
          <span className="font-bold text-slate-800 block text-[11px]">
            Institution Profile Photo / Emblem
          </span>
          <div className="flex items-center gap-2 flex-wrap">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handlePhotoUpload}
              className="hidden"
            />
            <button
              type="button"
              disabled={uploadingPhoto || !isCloudAdmin}
              onClick={() => fileInputRef.current?.click()}
              className="px-2.5 py-1 bg-blue-700 hover:bg-blue-600 text-white font-bold rounded-lg text-[11px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
            >
              {uploadingPhoto ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <Camera className="w-3 h-3" />
              )}
              <span>{logoUrl ? 'Change Photo' : 'Upload Photo'}</span>
            </button>
            {logoUrl && (
              <button
                type="button"
                disabled={!isCloudAdmin}
                onClick={() => setLogoUrl(null)}
                className="px-2.5 py-1 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 font-bold rounded-lg text-[11px] inline-flex items-center gap-1 cursor-pointer"
                title="Clear uploaded photo and use the Book & Pen App Icon"
              >
                <Trash2 className="w-3 h-3" />
                <span>Use App Logo</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Name & Reg No */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div className="sm:col-span-2">
          <label className="font-bold text-slate-700 block mb-1">Institution Name:</label>
          <input
            type="text"
            required
            maxLength={200}
            value={institutionName}
            onChange={(e) => setInstitutionName(e.target.value)}
            placeholder="e.g. IRSHADUSWIBYAN MADRASA"
            className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold focus:ring-1 focus:ring-emerald-500 focus:outline-none"
          />
        </div>
        <div>
          <label className="font-bold text-slate-700 block mb-1">Reg No:</label>
          <input
            type="text"
            required
            maxLength={50}
            value={regNo}
            onChange={(e) => setRegNo(e.target.value)}
            placeholder="e.g. 3774"
            className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-mono font-bold focus:ring-1 focus:ring-emerald-500 focus:outline-none"
          />
        </div>
      </div>

      {/* Place & Tagline */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div>
          <label className="font-bold text-slate-700 flex items-center gap-1 mb-1">
            <MapPin className="w-3 h-3 text-emerald-700" />
            <span>Place / Town:</span>
          </label>
          <input
            type="text"
            maxLength={200}
            value={place}
            onChange={(e) => setPlace(e.target.value)}
            placeholder="e.g. Thekkumuri, Malappuram Dt"
            className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs focus:ring-1 focus:ring-emerald-500 focus:outline-none"
          />
        </div>
        <div>
          <label className="font-bold text-slate-700 block mb-1">Header Subtitle:</label>
          <input
            type="text"
            maxLength={200}
            value={subtitle}
            onChange={(e) => setSubtitle(e.target.value)}
            placeholder="Monthly Fee Register & Ledger System"
            className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs focus:ring-1 focus:ring-emerald-500 focus:outline-none"
          />
        </div>
      </div>

      {/* Full Address */}
      <div>
        <label className="font-bold text-slate-700 block mb-1">Full Address:</label>
        <textarea
          rows={2}
          maxLength={250}
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          placeholder="Full postal / street address of the Madrasa"
          className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs focus:ring-1 focus:ring-emerald-500 focus:outline-none resize-none"
        />
      </div>

      <button
        type="submit"
        disabled={saving || !isCloudAdmin}
        className="px-4 py-2 bg-emerald-800 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs cursor-pointer shadow transition inline-flex items-center gap-1.5 disabled:opacity-60"
      >
        {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
        <span>Save Institution Profile</span>
      </button>
    </form>
  );
};
