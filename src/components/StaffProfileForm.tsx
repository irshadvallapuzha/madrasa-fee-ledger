import React, { useState, useEffect, useRef } from 'react';
import { useMadrasa } from '../context/MadrasaContext';
import { compressImageFileToDataUrl } from '../utils/imageUtils';
import { getLiveCollectorBook } from '../utils/feeCalculator';
import {
  User,
  Camera,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Phone,
  Mail,
  BookOpen,
} from 'lucide-react';

export const StaffProfileForm: React.FC = () => {
  const { staffProfile, collectors, currentUser, updateMyProfile, isCloudAdmin } = useMadrasa();
  const liveBook = getLiveCollectorBook(collectors, currentUser);

  const [name, setName] = useState(staffProfile?.name || currentUser.name);
  const [phone, setPhone] = useState(staffProfile?.phone || currentUser.phone || '');
  const [photoUrl, setPhotoUrl] = useState<string | null>(
    staffProfile?.photoUrl ?? currentUser.photoUrl ?? null
  );

  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; msg: string } | null>(
    null
  );
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setName(staffProfile?.name || currentUser.name);
    setPhone(staffProfile?.phone || currentUser.phone || '');
    setPhotoUrl(staffProfile?.photoUrl ?? currentUser.photoUrl ?? null);
  }, [staffProfile, currentUser.name, currentUser.phone, currentUser.photoUrl]);

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setStatusMsg(null);
    setUploading(true);
    try {
      const compressed = await compressImageFileToDataUrl(file, {
        maxDim: 220,
        maxLength: 160000,
      });
      setPhotoUrl(compressed);
    } catch (err: any) {
      setStatusMsg({
        type: 'error',
        msg: err?.message || 'Could not process selected photo.',
      });
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    setSaving(true);
    const res = await updateMyProfile({ name, phone, photoUrl });
    setSaving(false);
    setStatusMsg({
      type: res.success ? 'success' : 'error',
      msg: res.message,
    });
  };

  const initials = (name || 'US')
    .trim()
    .split(/\s+/)
    .map((p) => p[0] || '')
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <form
      onSubmit={handleSave}
      className="p-3.5 sm:p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3 text-xs"
    >
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200">
        <div className="flex items-center gap-2">
          <User className="w-4 h-4 text-blue-700" />
          <div>
            <h4 className="font-bold text-slate-900 text-sm">My Personal Profile</h4>
            <p className="text-[10px] text-slate-600">
              View or update your display name, phone number, and profile photo
            </p>
          </div>
        </div>
        <span
          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
            isCloudAdmin
              ? 'bg-emerald-100 text-emerald-900'
              : 'bg-blue-100 text-blue-900'
          }`}
        >
          {isCloudAdmin ? 'Master Admin' : 'Collector Usthad'}
        </span>
      </div>

      {statusMsg && (
        <div
          className={`p-2.5 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
            statusMsg.type === 'success'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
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

      {/* Personal Avatar Picker */}
      <div className="flex items-center gap-3 p-2.5 bg-white border border-slate-200 rounded-xl">
        <div className="w-14 h-14 rounded-full bg-gradient-to-br from-emerald-600 to-teal-700 text-white font-black text-base flex items-center justify-center overflow-hidden flex-shrink-0 border-2 border-emerald-300 shadow-sm">
          {photoUrl ? (
            <img src={photoUrl} alt={name} className="w-full h-full object-cover" />
          ) : (
            <span>{initials}</span>
          )}
        </div>
        <div className="flex-1 min-w-0 space-y-1.5">
          <span className="font-bold text-slate-800 block text-[11px]">Profile Photo</span>
          <div className="flex items-center gap-2 flex-wrap">
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              onChange={handlePhotoSelect}
              className="hidden"
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileRef.current?.click()}
              className="px-2.5 py-1 bg-blue-700 hover:bg-blue-600 text-white font-bold rounded-lg text-[11px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
            >
              {uploading ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <Camera className="w-3 h-3" />
              )}
              <span>{photoUrl ? 'Change Photo' : 'Upload Photo'}</span>
            </button>
            {photoUrl && (
              <button
                type="button"
                onClick={() => setPhotoUrl(null)}
                className="px-2.5 py-1 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 font-bold rounded-lg text-[11px] inline-flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
                <span>Remove</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Read-only Identity Badges */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <div className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg flex items-center gap-2">
          <Mail className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
          <div className="min-w-0">
            <span className="text-[10px] text-slate-400 block leading-none">Signed-In Email</span>
            <span className="font-mono font-semibold text-slate-800 truncate block">
              {staffProfile?.email || currentUser.email || '—'}
            </span>
          </div>
        </div>
        <div className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg flex items-center gap-2">
          <BookOpen className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
          <div className="min-w-0">
            <span className="text-[10px] text-slate-400 block leading-none">Assigned Desk</span>
            <span className="font-bold text-slate-800 truncate block">
              {!isCloudAdmin ? liveBook : staffProfile?.receiptBook || 'All Registers (Admin)'}
            </span>
          </div>
        </div>
      </div>

      {/* Editable Name & Phone */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div>
          <label className="font-bold text-slate-700 block mb-1">Full Name:</label>
          <input
            type="text"
            required
            maxLength={120}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Your full name"
            className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold focus:ring-1 focus:ring-blue-500 focus:outline-none"
          />
        </div>
        <div>
          <label className="font-bold text-slate-700 flex items-center gap-1 mb-1">
            <Phone className="w-3 h-3 text-slate-500" />
            <span>Phone / WhatsApp Number:</span>
          </label>
          <input
            type="tel"
            maxLength={30}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="e.g. 9876543210"
            className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-mono focus:ring-1 focus:ring-blue-500 focus:outline-none"
          />
        </div>
      </div>

      <button
        type="submit"
        disabled={saving}
        className="px-4 py-2 bg-blue-700 hover:bg-blue-600 text-white font-bold rounded-xl text-xs cursor-pointer shadow transition inline-flex items-center gap-1.5 disabled:opacity-60"
      >
        {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
        <span>Save My Profile</span>
      </button>
    </form>
  );
};
