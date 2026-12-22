import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Check,
  Edit,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Layers,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Upload,
  Users,
  X,
  ZoomIn,
} from 'lucide-react';
import toast from 'react-hot-toast';
import adminApi from '../../services/adminApi';
import LandingHeroCardsPanel from './LandingHeroCardsPanel';
import { removeStudioBackgroundToBlob } from '../../utils/removePortraitBg';
import { DEFAULT_BG_PROMPTS, RANDOM_BG_PROMPTS } from '../../utils/heroBgPrompts';
import { RANDOM_HERO_PORTRAIT_PROMPTS } from '../../utils/heroPortraitPrompts';

const inputClass =
  'w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-500 focus:bg-white focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 transition-all';

const DEFAULT_HERO_PROMPT =
  'Ignore previous context and generate a completely fresh standalone image: Full-body studio portrait of a pretty young Thai female office specialist with a graceful hourglass figure, wearing a bright stylish beige, ivory, or soft pastel blazer with crisp white shirt (NOT dark navy blue), warm confident smile, relaxed standing pose, isolated on a pure clean white studio background, soft commercial studio lighting, sharp photorealistic photography';

export default function HeroPortraitsTab() {
  const queryClient = useQueryClient();
  const [subTab, setSubTab] = useState('cards'); // 'cards' | 'portraits' | 'backgrounds'
  const [editingItem, setEditingItem] = useState(null);
  const [label, setLabel] = useState('');
  const [ministryTag, setMinistryTag] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [sortOrder, setSortOrder] = useState(0);
  const [selectedFile, setSelectedFile] = useState(null);
  const [aiPrompt, setAiPrompt] = useState(DEFAULT_HERO_PROMPT);
  const [bgSection, setBgSection] = useState('general');
  const [bgLabel, setBgLabel] = useState('');
  const [bgPrompt, setBgPrompt] = useState(DEFAULT_BG_PROMPTS.general);
  const [batchRemovingBg, setBatchRemovingBg] = useState(false);
  const [previewItem, setPreviewItem] = useState(null);

  const { data: allHeroAssets = [], isLoading: loadingPortraits } = useQuery({
    queryKey: ['hero_portraits'],
    queryFn: adminApi.getHeroPortraits,
  });

  const portraits = allHeroAssets.filter(
    (item) => (item.asset_type || 'portrait') !== 'background'
  );
  const backgrounds = allHeroAssets.filter((item) => item.asset_type === 'background');

  const {
    data: top5Res,
    isLoading: loadingTop5,
    refetch: refetchTop5,
  } = useQuery({
    queryKey: ['hero_top5_preview'],
    queryFn: adminApi.getHeroTop5,
  });

  const top5List = top5Res?.data || [];

  const resetForm = () => {
    setEditingItem(null);
    setLabel('');
    setMinistryTag('');
    setImageUrl('');
    setSortOrder(0);
    setSelectedFile(null);
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (selectedFile) {
        let uploadFile = selectedFile;
        try {
          const objUrl = URL.createObjectURL(selectedFile);
          const pngBlob = await removeStudioBackgroundToBlob(objUrl);
          URL.revokeObjectURL(objUrl);
          if (pngBlob) {
            uploadFile = new File([pngBlob], 'portrait-nobg.png', { type: 'image/png' });
          }
        } catch {}
        const fd = new FormData();
        fd.append('file', uploadFile);
        fd.append('label', label || 'ข้าราชการหญิง');
        fd.append('ministry_tag', ministryTag);
        fd.append('sort_order', String(sortOrder || 0));
        fd.append('is_active', editingItem ? String(editingItem.is_active ?? 1) : '1');
        return editingItem
          ? adminApi.updateHeroPortrait(editingItem.id, fd)
          : adminApi.createHeroPortrait(fd);
      }

      const payload = {
        label: label || 'ข้าราชการหญิง',
        ministry_tag: ministryTag,
        image_url: imageUrl,
        sort_order: Number(sortOrder) || 0,
        is_active: editingItem ? editingItem.is_active ?? 1 : 1,
      };
      return editingItem
        ? adminApi.updateHeroPortrait(editingItem.id, payload)
        : adminApi.createHeroPortrait(payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries(['hero_portraits']);
      queryClient.invalidateQueries(['hero_top5_preview']);
      toast.success(editingItem ? 'อัปเดตรูปฮีโร่แล้ว' : 'เพิ่มรูปฮีโร่สำเร็จ');
      resetForm();
    },
    onError: (err) => {
      toast.error(err?.response?.data?.message || 'บันทึกรูปไม่สำเร็จ');
    },
  });

  const toggleActiveMutation = useMutation({
    mutationFn: (item) =>
      adminApi.updateHeroPortrait(item.id, {
        is_active: item.is_active ? 0 : 1,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries(['hero_portraits']);
      queryClient.invalidateQueries(['hero_top5_preview']);
      toast.success('อัปเดตสถานะแล้ว');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => adminApi.deleteHeroPortrait(id),
    onSuccess: () => {
      queryClient.invalidateQueries(['hero_portraits']);
      queryClient.invalidateQueries(['hero_top5_preview']);
      toast.success('ลบรูปเรียบร้อย');
    },
    onError: () => toast.error('ลบไม่สำเร็จ'),
  });

  const promptMutation = useMutation({
    mutationFn: () =>
      adminApi.generateHeroPrompt({
        label: label.trim(),
        ministry_tag: ministryTag.trim(),
        hint: aiPrompt.trim() === DEFAULT_HERO_PROMPT ? '' : aiPrompt.trim().slice(0, 120),
      }),
    onSuccess: (res) => {
      if (res?.prompt) {
        setAiPrompt(res.prompt);
        toast.success('สุ่ม & สร้าง Prompt ใหม่แล้ว (ท่าทางไม่ซ้ำ)');
      }
    },
    onError: () => {
      toast.error('สร้าง Prompt ไม่สำเร็จ');
    },
  });

  const generateMutation = useMutation({
    mutationFn: () =>
      adminApi.generateHeroPortrait({
        label: label.trim() || 'ข้าราชการหญิง AI',
        ministry_tag: ministryTag.trim(),
        sort_order: Number(sortOrder) || 0,
        prompt: aiPrompt.trim() || DEFAULT_HERO_PROMPT,
      }),
    onSuccess: async (res) => {
      const created = res?.data;
      if (created?.id && created?.image_url) {
        try {
          const pngBlob = await removeStudioBackgroundToBlob(created.image_url);
          if (pngBlob) {
            const fd = new FormData();
            fd.append('file', new File([pngBlob], `portrait-${created.id}.png`, { type: 'image/png' }));
            fd.append('label', created.label || 'ข้าราชการหญิง AI');
            fd.append('ministry_tag', created.ministry_tag || '');
            fd.append('sort_order', String(created.sort_order ?? 0));
            fd.append('is_active', String(created.is_active ?? 1));
            await adminApi.updateHeroPortrait(created.id, fd);
          }
        } catch {}
      }
      queryClient.invalidateQueries(['hero_portraits']);
      queryClient.invalidateQueries(['hero_top5_preview']);
      const via = res?.provider === 'huggingface_flux' ? 'Hugging Face FLUX' : 'Cloudflare AI';
      toast.success(`เจนรูป (${via}) ลบพื้นหลัง & อัปเข้าคลังสำเร็จ!`);
      resetForm();
    },
    onError: (err) => {
      toast.error(err?.response?.data?.message || 'เจนรูป AI ไม่สำเร็จ');
    },
  });

  const generateBgMutation = useMutation({
    mutationFn: () =>
      adminApi.generateHeroPortrait({
        label:
          bgLabel.trim() ||
          (bgSection === 'scholarship' ? 'พื้นหลังข่าวทุน AI' : 'พื้นหลังข่าวทั่วไป AI'),
        ministry_tag: bgSection,
        prompt: bgPrompt,
        asset_type: 'background',
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries(['hero_portraits']);
      setBgLabel('');
      toast.success(
        `เจนภาพพื้นหลัง AI & อัปเข้าคลังสำเร็จ! (${res?.provider || 'AI'})`
      );
    },
    onError: (err) => {
      toast.error(err?.response?.data?.message || 'เจนภาพพื้นหลังไม่สำเร็จ');
    },
  });

  const handleBatchRemovePortraitBg = async () => {
    if (!portraits.length || batchRemovingBg) return;
    setBatchRemovingBg(true);
    let updated = 0;
    try {
      for (const item of portraits) {
        if (!item?.image_url) continue;
        try {
          const pngBlob = await removeStudioBackgroundToBlob(item.image_url);
          if (!pngBlob) continue;
          const fd = new FormData();
          fd.append('file', new File([pngBlob], `portrait-${item.id}.png`, { type: 'image/png' }));
          fd.append('label', item.label || 'ข้าราชการหญิง');
          fd.append('ministry_tag', item.ministry_tag || '');
          fd.append('sort_order', String(item.sort_order ?? 0));
          fd.append('is_active', String(item.is_active ?? 1));
          await adminApi.updateHeroPortrait(item.id, fd);
          updated++;
        } catch {}
      }
      queryClient.invalidateQueries(['hero_portraits']);
      queryClient.invalidateQueries(['hero_top5_preview']);
      toast.success(`ลบพื้นหลังสำเร็จ ${updated}/${portraits.length} รูป!`);
    } finally {
      setBatchRemovingBg(false);
    }
  };

  const startEdit = (item) => {
    setEditingItem(item);
    setLabel(item.label || '');
    setMinistryTag(item.ministry_tag || '');
    setImageUrl(item.image_url || '');
    setSortOrder(item.sort_order ?? 0);
    setSelectedFile(null);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!selectedFile && !imageUrl.trim()) {
      toast.error('กรุณาอัปโหลดไฟล์รูป หรือใส่ URL รูปภาพ');
      return;
    }
    saveMutation.mutate();
  };

  return (
    <div className="space-y-6">
      {/* Sub-Navigation Pills */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-white/90 backdrop-blur-sm p-2.5 border border-slate-200/80 shadow-sm">
        <button
          type="button"
          onClick={() => setSubTab('cards')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-bold transition-all cursor-pointer ${
            subTab === 'cards'
              ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <Layers size={16} />
          <span>การ์ดฮีโร่และคลัง</span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('portraits')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-bold transition-all cursor-pointer ${
            subTab === 'portraits'
              ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <Users size={16} />
          <span>ฮีโร่หญิงและคลัง ({portraits.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('backgrounds')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-bold transition-all cursor-pointer ${
            subTab === 'backgrounds'
              ? 'bg-gradient-to-r from-fuchsia-600 to-indigo-600 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <ImageIcon size={16} />
          <span>พื้นหลังและคลัง ({backgrounds.length})</span>
        </button>
      </div>

      {/* Sub-Tab 1: Landing Hero Card Generator & Library */}
      {subTab === 'cards' && (
        <LandingHeroCardsPanel portraits={portraits} backgrounds={backgrounds} />
      )}

      {/* Sub-Tab 2: Female Hero Portraits & Library */}
      {subTab === 'portraits' && (
        <>
          {/* Live Top 5 Automation Preview */}
      <div className="rounded-2xl bg-white/90 backdrop-blur-sm p-5 border border-slate-200/80 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Users size={18} className="text-indigo-600" />
              <span>ตัวอย่าง 5 อันดับหน่วยงานบนหน้าแรก (กรองงานไม่หมดอายุอัตโนมัติ)</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              ระบบคัดจากข่าวงานราชการที่ยังไม่หมดเขตรับสมัครและรับอัตราว่างเยอะสุด 5 อันดับแรก
            </p>
          </div>
          <button
            type="button"
            onClick={() => refetchTop5()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            <RefreshCw size={13} />
            <span>รีเฟรช Top 5</span>
          </button>
        </div>

        {loadingTop5 ? (
          <div className="text-xs text-slate-500 py-4">กำลังโหลดอันดับ...</div>
        ) : top5List.length === 0 ? (
          <div className="text-xs text-slate-500 py-4">
            ยังไม่มีงานราชการที่เปิดรับอยู่ในระบบ
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {top5List.map((ag, idx) => (
              <div
                key={`${ag.ministry}-${ag.department}-${idx}`}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/80 p-3"
              >
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-indigo-600 text-xs font-bold text-white">
                    #{idx + 1}
                  </span>
                  <span className="rounded-lg bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-800">
                    {ag.count} อัตรา
                  </span>
                </div>

                {ag.portrait_url && (
                  <div className="my-2 flex h-28 items-center justify-center rounded-lg bg-white border border-slate-100 overflow-hidden">
                    <img
                      src={ag.portrait_url}
                      alt={ag.department}
                      className="h-full w-auto object-contain"
                    />
                  </div>
                )}

                <div>
                  <div className="text-xs font-bold text-slate-900 line-clamp-1">
                    {ag.department}
                  </div>
                  <div className="text-[11px] text-slate-500 line-clamp-1">
                    {ag.ministry}
                  </div>
                  {ag.applicationEnd && (
                    <div className="text-[11px] font-semibold text-rose-600 mt-1">
                      ปิดรับ {ag.applicationEnd}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add / Edit Portrait Form */}
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl bg-white/95 p-5 border border-slate-200/80 shadow-sm space-y-4"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <ImageIcon size={18} className="text-indigo-600" />
            <span>
              {editingItem ? `แก้ไขรูป: ${editingItem.label}` : 'เพิ่มรูปข้าราชการหญิงใหม่'}
            </span>
          </h3>
          {editingItem && (
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-800"
            >
              <X size={14} />
              <span>ยกเลิกแก้ไข</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              ชื่อรูป / ชุด
            </label>
            <input
              type="text"
              placeholder="เช่น ข้าราชการหญิง ชุดกากี"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              className={inputClass}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              แท็กกระทรวง/หน่วยงาน (ไม่บังคับ)
            </label>
            <input
              type="text"
              placeholder="เช่น คลัง|สรรพสามิต|บัญชีกลาง"
              value={ministryTag}
              onChange={(e) => setMinistryTag(e.target.value)}
              className={inputClass}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              URL รูปภาพ (หรืออัปโหลดไฟล์)
            </label>
            <input
              type="text"
              placeholder="/images/hero/..."
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              className={inputClass}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              ลำดับ (Sort Order)
            </label>
            <input
              type="number"
              value={sortOrder}
              onChange={(e) => setSortOrder(Number(e.target.value) || 0)}
              className={inputClass}
            />
          </div>
        </div>

        {!editingItem && (
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-semibold text-slate-600">
                AI Prompt เริ่มต้น (แก้ไขเพิ่มเติมได้ก่อนกดเจนรูป)
              </label>
              <div className="flex items-center gap-3 flex-wrap">
                <button
                  type="button"
                  onClick={() => {
                    const pool = RANDOM_HERO_PORTRAIT_PROMPTS.filter((p) => p !== aiPrompt);
                    const picked = pool[Math.floor(Math.random() * pool.length)] || RANDOM_HERO_PORTRAIT_PROMPTS[0];
                    setAiPrompt(picked);
                    toast.success(`สุ่ม Prompt สำเร็จ (${RANDOM_HERO_PORTRAIT_PROMPTS.length} แบบ)`);
                  }}
                  disabled={promptMutation.isPending || generateMutation.isPending}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 hover:text-emerald-800 disabled:opacity-60"
                >
                  <RefreshCw size={12} />
                  <span>สุ่ม Prompt ({RANDOM_HERO_PORTRAIT_PROMPTS.length} แบบ)</span>
                </button>
                <button
                  type="button"
                  onClick={() => promptMutation.mutate()}
                  disabled={promptMutation.isPending || generateMutation.isPending}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-fuchsia-600 hover:text-fuchsia-800 disabled:opacity-60"
                >
                  <Sparkles size={12} className={promptMutation.isPending ? 'animate-spin' : ''} />
                  <span>{promptMutation.isPending ? 'กำลังคิด Prompt...' : 'เจน Prompt ใหม่ (สุ่มท่า AI)'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAiPrompt(DEFAULT_HERO_PROMPT)}
                  className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-800"
                >
                  รีเซ็ตเป็นค่าเริ่มต้น
                </button>
              </div>
            </div>
            <textarea
              rows={2}
              value={aiPrompt}
              onChange={(e) => setAiPrompt(e.target.value)}
              placeholder={DEFAULT_HERO_PROMPT}
              className={inputClass}
            />
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <label className="inline-flex items-center gap-2 rounded-xl border border-dashed border-indigo-300 bg-indigo-50/60 px-4 py-2 text-xs font-bold text-indigo-700 cursor-pointer hover:bg-indigo-100/70">
            <Upload size={15} />
            <span>
              {selectedFile
                ? `เลือกไฟล์: ${selectedFile.name}`
                : 'อัปโหลดไฟล์ PNG/JPG ขึ้น R2'}
            </span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
            />
          </label>

          <div className="flex flex-wrap items-center gap-2.5">
            {!editingItem && (
              <button
                type="button"
                onClick={() => generateMutation.mutate()}
                disabled={generateMutation.isPending || saveMutation.isPending}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-fuchsia-600 to-violet-600 hover:from-fuchsia-700 hover:to-violet-700 px-4 py-2.5 text-sm font-bold text-white shadow-sm disabled:opacity-60"
              >
                <Sparkles size={16} className={generateMutation.isPending ? 'animate-spin' : ''} />
                <span>
                  {generateMutation.isPending
                    ? 'กำลังเจนรูป AI + อัปขึ้น R2...'
                    : 'เจนรูป AI & อัปเข้าคลังอัตโนมัติ'}
                </span>
              </button>
            )}

            <button
              type="submit"
              disabled={saveMutation.isPending || generateMutation.isPending}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 px-5 py-2.5 text-sm font-bold text-white shadow-sm disabled:opacity-60"
            >
              {editingItem ? <Check size={16} /> : <Plus size={16} />}
              <span>
                {saveMutation.isPending
                  ? 'กำลังบันทึก...'
                  : editingItem
                    ? 'บันทึกการแก้ไข'
                    : 'เพิ่มรูปเข้าคลัง'}
              </span>
            </button>
          </div>
        </div>
      </form>

      {/* Portraits Pool Grid */}
      <div className="rounded-2xl bg-white/90 p-5 border border-slate-200/80 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <h3 className="text-base font-bold text-slate-900">
            คลังรูปฮีโร่ทั้งหมด ({portraits.length} รูป)
          </h3>
          {portraits.length > 0 && (
            <button
              type="button"
              disabled={batchRemovingBg}
              onClick={handleBatchRemovePortraitBg}
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-700 hover:bg-indigo-100 disabled:opacity-60 cursor-pointer"
            >
              <Sparkles size={13} />
              <span>{batchRemovingBg ? 'กำลังลบพื้นหลังทุกรูป...' : 'ลบพื้นหลังทุกรูปในคลัง (PNG โปร่งใส)'}</span>
            </button>
          )}
        </div>

        {loadingPortraits ? (
          <div className="text-sm text-slate-500 py-6">กำลังโหลดคลังรูป...</div>
        ) : portraits.length === 0 ? (
          <div className="text-sm text-slate-500 py-6">ยังไม่มีรูปในคลัง</div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {portraits.map((item) => (
              <div
                key={item.id}
                className={`flex flex-col justify-between rounded-2xl border p-3 transition-all ${
                  item.is_active
                    ? 'border-slate-200 bg-white'
                    : 'border-slate-200/60 bg-slate-100/70 opacity-60'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setPreviewItem(item)}
                  title="คลิกเพื่อขยายรูป"
                  className="group relative flex h-44 w-full items-center justify-center rounded-xl bg-slate-50 overflow-hidden mb-3 cursor-zoom-in focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                >
                  <img
                    src={item.image_url}
                    alt={item.label || 'Hero portrait'}
                    className="h-full w-auto object-contain transition-transform duration-200 group-hover:scale-105"
                  />
                  <span className="absolute top-2 left-2 rounded-md bg-black/60 px-1.5 py-0.5 text-[10px] font-bold text-white">
                    #{item.sort_order ?? 0}
                  </span>
                  <span className="absolute bottom-2 right-2 rounded-lg bg-black/65 p-1.5 text-white opacity-0 transition-opacity group-hover:opacity-100">
                    <ZoomIn size={14} />
                  </span>
                </button>

                <div>
                  <div className="text-xs font-bold text-slate-900 truncate">
                    {item.label || 'ไม่มีชื่อ'}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate mt-0.5">
                    {item.ministry_tag || 'ใช้ได้ทุกหน่วยงาน'}
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between gap-1 border-t border-slate-100 pt-2">
                  <button
                    type="button"
                    onClick={() => toggleActiveMutation.mutate(item)}
                    title={item.is_active ? 'ปิดการใช้งาน' : 'เปิดการใช้งาน'}
                    className={`p-1.5 rounded-lg text-xs font-semibold ${
                      item.is_active
                        ? 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100'
                        : 'text-slate-600 bg-slate-200 hover:bg-slate-300'
                    }`}
                  >
                    {item.is_active ? <Eye size={14} /> : <EyeOff size={14} />}
                  </button>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => startEdit(item)}
                      title="แก้ไข"
                      className="p-1.5 rounded-lg text-indigo-700 bg-indigo-50 hover:bg-indigo-100"
                    >
                      <Edit size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm('ต้องการลบรูปนี้ใช่ไหม?')) {
                          deleteMutation.mutate(item.id);
                        }
                      }}
                      title="ลบ"
                      className="p-1.5 rounded-lg text-rose-700 bg-rose-50 hover:bg-rose-100"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
        </>
      )}

      {/* Sub-Tab 3: Hero Backgrounds Generator & Library */}
      {subTab === 'backgrounds' && (
        <>
          {/* Add Hero Background Form (AI Generator with Default Prompts) */}
      <div className="rounded-2xl bg-white/95 p-5 border border-slate-200/80 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <ImageIcon size={18} className="text-fuchsia-600" />
            <span>เพิ่มภาพพื้นหลังฮีโร่ใหม่ (Hero Background)</span>
          </h3>
          <div className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => {
                setBgSection('jobs');
                setBgPrompt(DEFAULT_BG_PROMPTS.jobs);
              }}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                bgSection === 'jobs'
                  ? 'bg-violet-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              โทนม่วง/ขาว (รับสมัครงาน)
            </button>
            <button
              type="button"
              onClick={() => {
                setBgSection('general');
                setBgPrompt(DEFAULT_BG_PROMPTS.general);
              }}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                bgSection === 'general'
                  ? 'bg-amber-400 text-amber-950 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              โทนเหลืองสนุก (ข่าวทั่วไป)
            </button>
            <button
              type="button"
              onClick={() => {
                setBgSection('scholarship');
                setBgPrompt(DEFAULT_BG_PROMPTS.scholarship);
              }}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                bgSection === 'scholarship'
                  ? 'bg-sky-500 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              โทนน้ำเงินความหวัง (ข่าวทุน)
            </button>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            ชื่อภาพพื้นหลัง (ไม่บังคับ)
          </label>
          <input
            type="text"
            className={inputClass}
            placeholder={
              bgSection === 'jobs'
                ? 'เช่น พื้นหลังรับสมัครงาน ม่วงขาว'
                : bgSection === 'scholarship'
                ? 'เช่น พื้นหลังข่าวทุน น้ำเงินความหวัง'
                : 'เช่น พื้นหลังข่าวทั่วไป เหลืองสนุก'
            }
            value={bgLabel}
            onChange={(e) => setBgLabel(e.target.value)}
          />
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-semibold text-slate-700">
              AI Prompt พื้นหลังเริ่มต้น (แก้ไขเพิ่มเติมได้ก่อนกดเจนรูป)
            </label>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  const pool = RANDOM_BG_PROMPTS[bgSection] || RANDOM_BG_PROMPTS.general;
                  const candidates = pool.filter((p) => p !== bgPrompt);
                  const next = candidates[Math.floor(Math.random() * candidates.length)] || pool[0];
                  setBgPrompt(next);
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700 cursor-pointer"
              >
                <Sparkles size={12} />
                <span>สุ่ม Prompt ใหม่ ({(RANDOM_BG_PROMPTS[bgSection] || RANDOM_BG_PROMPTS.general).length} แบบ)</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  setBgPrompt(DEFAULT_BG_PROMPTS[bgSection] || DEFAULT_BG_PROMPTS.general)
                }
                className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                รีเซ็ตเป็นค่าเริ่มต้น
              </button>
            </div>
          </div>
          <textarea
            rows={4}
            className={inputClass}
            value={bgPrompt}
            onChange={(e) => setBgPrompt(e.target.value)}
          />
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            disabled={generateBgMutation.isPending || !bgPrompt.trim()}
            onClick={() => generateBgMutation.mutate()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-fuchsia-600 to-indigo-600 px-5 py-2.5 text-sm font-bold text-white shadow-md shadow-fuchsia-500/20 hover:brightness-105 disabled:opacity-60 cursor-pointer"
          >
            <Sparkles size={16} />
            <span>
              {generateBgMutation.isPending
                ? 'กำลังเจนพื้นหลัง...'
                : 'เจนพื้นหลัง AI & อัปเข้าคลังอัตโนมัติ'}
            </span>
          </button>
        </div>
      </div>

      {/* Hero Backgrounds Gallery */}
      <div className="rounded-2xl bg-white/95 p-5 border border-slate-200/80 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-bold text-slate-900">
            คลังภาพพื้นหลังฮีโร่ทั้งหมด ({backgrounds.length} รูป)
          </h3>
        </div>

        {loadingPortraits ? (
          <div className="text-xs text-slate-500 py-6 text-center">กำลังโหลดคลังภาพ...</div>
        ) : backgrounds.length === 0 ? (
          <div className="text-xs text-slate-500 py-6 text-center">
            ยังไม่มีภาพพื้นหลังในคลัง กดปุ่ม &quot;เจนพื้นหลัง AI &amp; อัปเข้าคลังอัตโนมัติ&quot; ด้านบนได้เลย
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {backgrounds.map((bg) => (
              <div
                key={bg.id}
                className={`flex flex-col justify-between rounded-2xl border p-3 transition-all ${
                  bg.is_active
                    ? 'border-slate-200 bg-white'
                    : 'border-slate-200/60 bg-slate-100/70 opacity-60'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setPreviewItem(bg)}
                  title="คลิกเพื่อขยายรูป"
                  className="group relative flex h-36 w-full items-center justify-center rounded-xl bg-slate-50 overflow-hidden mb-3 cursor-zoom-in focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                >
                  <img
                    src={bg.image_url}
                    alt={bg.label || 'Hero background'}
                    className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                  />
                  <span className="absolute top-2 left-2 rounded-md bg-black/60 px-1.5 py-0.5 text-[10px] font-bold text-white">
                    #{bg.sort_order ?? 0}
                  </span>
                  <span className="absolute bottom-2 right-2 rounded-lg bg-black/65 p-1.5 text-white opacity-0 transition-opacity group-hover:opacity-100">
                    <ZoomIn size={14} />
                  </span>
                </button>

                <div>
                  <div className="text-xs font-bold text-slate-900 truncate">
                    {bg.label || 'ภาพพื้นหลัง AI'}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate mt-0.5">
                    {bg.ministry_tag === 'scholarship' ? 'ข่าวทุน (น้ำเงิน)' : 'ข่าวทั่วไป (เหลือง)'}
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between gap-1 border-t border-slate-100 pt-2">
                  <button
                    type="button"
                    onClick={() => toggleActiveMutation.mutate(bg)}
                    title={bg.is_active ? 'ปิดการใช้งาน' : 'เปิดการใช้งาน'}
                    className={`p-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                      bg.is_active
                        ? 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100'
                        : 'text-slate-600 bg-slate-200 hover:bg-slate-300'
                    }`}
                  >
                    {bg.is_active ? <Eye size={14} /> : <EyeOff size={14} />}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm('ต้องการลบภาพพื้นหลังนี้ใช่ไหม?')) {
                        deleteMutation.mutate(bg.id);
                      }
                    }}
                    title="ลบ"
                    className="p-1.5 rounded-lg text-rose-700 bg-rose-50 hover:bg-rose-100 cursor-pointer"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
        </>
      )}

      {/* Lightbox Preview Modal */}
      {previewItem && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setPreviewItem(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-4xl w-full rounded-2xl bg-white p-4 shadow-2xl border border-slate-200"
          >
            <div className="flex items-center justify-between gap-3 mb-3">
              <div className="min-w-0">
                <h4 className="text-sm font-bold text-slate-900 truncate">
                  {previewItem.label || 'ดูรูปภาพขนาดใหญ่'}
                </h4>
                {previewItem.ministry_tag && (
                  <p className="text-xs text-slate-500 truncate">{previewItem.ministry_tag}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                aria-label="ปิดหน้าต่างขยายรูป"
                className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>
            <div className="flex items-center justify-center rounded-xl bg-[linear-gradient(45deg,#e2e8f0_25%,transparent_25%),linear-gradient(-45deg,#e2e8f0_25%,transparent_25%),linear-gradient(45deg,transparent_75%,#e2e8f0_75%),linear-gradient(-45deg,transparent_75%,#e2e8f0_75%)] bg-[length:20px_20px] bg-[position:0_0,0_10px,10px_-10px,-10px_0] bg-white p-4 overflow-hidden">
              <img
                src={previewItem.image_url}
                alt={previewItem.label || 'Preview'}
                className="max-h-[78vh] max-w-full object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
