import React, { useEffect, useState, useRef } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  BookOpen,
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  Lock,
  Mail,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  ArrowLeft,
} from 'lucide-react';
import api from '../services/api';

const PRODUCT_ID = 'law-summary-2570';
const SAMPLE_PDF_URL = `${process.env.NEXT_PUBLIC_API_URL || '/api'}/media/public%2Febooks%2FPreExam-Law-Summary-2570-SAMPLE.pdf`;
const STORAGE_KEY = 'preexam_last_ebook_order_v1';

export default function EbookCheckout() {
  const [buyerName, setBuyerName] = useState('');
  const [buyerEmail, setBuyerEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(false);
  const [resending, setResending] = useState(false);
  const [recoverOpen, setRecoverOpen] = useState(false);
  const [recoverEmail, setRecoverEmail] = useState('');
  const [recovering, setRecovering] = useState(false);

  // step: 'form' | 'qr' | 'paid'
  const [step, setStep] = useState('form');
  const [order, setOrder] = useState(null);
  const pollRef = useRef(null);

  // Resume pending/paid order if user refreshed after switching to banking app
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed?.orderId) {
          setOrder(parsed);
          setBuyerName(parsed.buyerName || '');
          setBuyerEmail(parsed.buyerEmail || '');
          setStep(parsed.status === 'paid' ? 'paid' : 'qr');
        }
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const checkOrderStatus = async (orderId, silent = true) => {
    if (!orderId) return;
    if (!silent) setChecking(true);
    try {
      const { data } = await api.get(`/ebooks/order-status?orderId=${encodeURIComponent(orderId)}`);
      if (data?.success && data.status === 'paid') {
        const paidOrder = {
          ...order,
          ...data,
          status: 'paid',
        };
        setOrder(paidOrder);
        setStep('paid');
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(paidOrder));
        } catch {
          // ignore
        }
        if (pollRef.current) {
          clearInterval(pollRef.current);
          pollRef.current = null;
        }
        toast.success('ชำระเงินสำเร็จ! พร้อมดาวน์โหลดและส่งลิงก์เข้าอีเมลแล้ว');
      } else if (!silent) {
        toast('ยังไม่พบยอดโอน กรุณารอสักครู่แล้วกดตรวจสอบอีกครั้ง', { icon: '⏳' });
      }
    } catch {
      if (!silent) toast.error('ตรวจสอบสถานะไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
    } finally {
      if (!silent) setChecking(false);
    }
  };

  // Auto-poll Stripe status every 3s while QR is shown
  useEffect(() => {
    if (step === 'qr' && order?.orderId) {
      checkOrderStatus(order.orderId, true);
      pollRef.current = setInterval(() => {
        checkOrderStatus(order.orderId, true);
      }, 3000);
    }
    return () => {
      if (pollRef.current) {
        clearInterval(pollRef.current);
        pollRef.current = null;
      }
    };
  }, [step, order?.orderId]);

  const handleCreateQr = async (e) => {
    e.preventDefault();
    const trimmedName = buyerName.trim();
    const trimmedEmail = buyerEmail.trim().toLowerCase();

    if (trimmedName.length < 2) {
      toast.error('กรุณากรอกชื่อ-นามสกุล หรือชื่อเล่น');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      toast.error('กรุณากรอกอีเมลให้ถูกต้อง (ใช้ส่งไฟล์ PDF)');
      return;
    }

    setLoading(true);
    try {
      const { data } = await api.post('/ebooks/create-promptpay', {
        productId: PRODUCT_ID,
        buyerName: trimmedName,
        buyerEmail: trimmedEmail,
      });

      if (!data?.success || !data?.qrImageUrl) {
        toast.error(data?.message || 'สร้าง QR Code ไม่สำเร็จ');
        return;
      }

      const newOrder = {
        ...data,
        status: 'pending',
      };
      setOrder(newOrder);
      setStep('qr');
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(newOrder));
      } catch {
        // ignore
      }
      toast.success('สร้าง QR Code PromptPay เรียบร้อย สแกนจ่ายได้เลยครับ');
    } catch (err) {
      toast.error(err?.response?.data?.message || 'เกิดข้อผิดพลาดในการสร้าง QR Code');
    } finally {
      setLoading(false);
    }
  };

  const handleResendEmail = async () => {
    if (!order?.orderId) return;
    setResending(true);
    try {
      const { data } = await api.post('/ebooks/resend-email', { orderId: order.orderId });
      if (data?.success) {
        toast.success(data.message || 'ส่งอีเมลซ้ำเรียบร้อยแล้ว');
        setOrder((prev) => ({ ...prev, emailSent: true, emailError: null }));
      } else {
        toast.error(data?.message || 'ส่งอีเมลไม่สำเร็จ');
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || 'ยังส่งอีเมลไม่สำเร็จ (สามารถดาวน์โหลดจากปุ่มด้านล่างได้ทันที)');
    } finally {
      setResending(false);
    }
  };

  const handleStartNewOrder = () => {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
    setOrder(null);
    setStep('form');
  };

  const handleRecoverOrder = async (e) => {
    e.preventDefault();
    const trimmed = recoverEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      toast.error('กรุณากรอกอีเมลที่ใช้สั่งซื้อให้ถูกต้อง');
      return;
    }
    setRecovering(true);
    try {
      const { data } = await api.post('/ebooks/recover-order', { email: trimmed });
      if (data?.success && data.status === 'paid') {
        const paidOrder = { ...data, status: 'paid' };
        setOrder(paidOrder);
        setBuyerName(paidOrder.buyerName || '');
        setBuyerEmail(paidOrder.buyerEmail || trimmed);
        setStep('paid');
        setRecoverOpen(false);
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(paidOrder));
        } catch {
          // ignore
        }
        toast.success('พบคำสั่งซื้อที่ชำระเงินแล้ว! ดาวน์โหลดไฟล์ได้ทันที');
      } else {
        toast.error(data?.message || 'ยังไม่พบคำสั่งซื้อที่ชำระเงินสำเร็จ');
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || 'ไม่พบรายการที่ชำระเงินแล้วสำหรับอีเมลนี้');
    } finally {
      setRecovering(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-950 via-indigo-950 to-slate-900 text-slate-100">
      {/* Top Bar */}
      <header className="border-b border-white/10 bg-slate-950/70 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5">
          <Link to="/" className="flex items-center gap-2.5 text-white hover:opacity-90">
            <img src="/logo.png" alt="PreExam" className="h-8 w-auto rounded bg-white px-2 py-0.5" />
            <span className="hidden text-sm font-medium text-slate-300 sm:inline">
              คลังสรุปเตรียมสอบ ก.พ. 2570
            </span>
          </Link>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/10"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            กลับหน้าหลัก
          </Link>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl grid-cols-1 gap-8 px-4 py-8 lg:grid-cols-12 lg:py-12">
        {/* Left: Product Details */}
        <section className="lg:col-span-7 space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/40 bg-amber-400/15 px-3.5 py-1 text-xs font-semibold text-amber-300">
            <Sparkles className="h-3.5 w-3.5" />
            อัปเดตใหม่ตามประกาศ ก.พ. e-Exam 2570
          </div>

          <div>
            <h1 className="text-3xl font-extrabold leading-tight text-white sm:text-4xl">
              ชุดสรุปกฎหมาย ก.พ. 2570{' '}
              <span className="text-amber-400">ครบ 6 ฉบับ + ข้อสอบจริง 60 ข้อ</span>
            </h1>
            <p className="mt-3 text-base text-slate-300 leading-relaxed">
              สรุปเนื้อหาอ่านเข้าใจง่าย ตัวอักษรใหญ่สบายตา พร้อมภาพจำ แผนผังโครงสร้าง ตารางเทียบจุดหลอก
              และข้อสอบจริง ก.พ. ปี 2567–2568 ท้ายบทครบทุกบท ส่งไฟล์ PDF เข้าอีเมลทันทีหลังสแกนจ่าย
            </p>
          </div>

          {/* Price Highlight */}
          <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-amber-400/30 bg-gradient-to-r from-amber-500/15 via-indigo-900/40 to-slate-900/60 p-5">
            <div>
              <div className="text-xs font-medium text-amber-200/90">ราคาพิเศษครบชุด (จ่ายครั้งเดียว)</div>
              <div className="flex items-baseline gap-2.5">
                <span className="text-4xl font-extrabold text-amber-400">89 บาท</span>
                <span className="text-sm text-slate-400 line-through">199 บาท</span>
              </div>
            </div>
            <div className="ml-auto">
              <a
                href={SAMPLE_PDF_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/20"
              >
                <FileText className="h-4 w-4 text-amber-300" />
                ดูตัวอย่างฟรี 12 หน้า
                <ExternalLink className="h-3.5 w-3.5 opacity-80" />
              </a>
            </div>
          </div>

          {/* What's Inside */}
          <div className="rounded-2xl border border-white/10 bg-white/5 p-6 space-y-4">
            <h2 className="flex items-center gap-2 text-lg font-bold text-white">
              <BookOpen className="h-5 w-5 text-amber-400" />
              สิ่งที่ได้รับในชุดนี้ (3 ไฟล์ครบจบ)
            </h2>
            <ul className="space-y-3.5 text-sm text-slate-200">
              <li className="flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
                <div>
                  <strong className="text-white">เล่มหลัก: สรุปกฎหมาย ก.พ. 2570 ครบ 6 ฉบับ (54 หน้า A4)</strong>
                  <p className="text-slate-400">
                    ครอบคลุมครบ พ.ร.บ. แผ่นดิน, พ.ร.ฎ. บ้านเมืองที่ดี (+ แพลตฟอร์มดิจิทัลกลาง), วิ.ปกครอง, ละเมิด,
                    จริยธรรม, อาญา ม.147–166 + ตารางเทียบคณะกรรมการ + ข้อสอบจริงท้ายบท 60 ข้อพร้อมเฉลย
                  </p>
                </div>
              </li>
              <li className="flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
                <div>
                  <strong className="text-white">แถมฟรี 1: คลังคำศัพท์อังกฤษออกสอบ ก.พ. 1,691 คำ (59 หน้า)</strong>
                  <p className="text-slate-400">
                    เรียงหมวด A–Z ระดับ A2–B2 พร้อมคำแปลไทย อ่านทบทวนได้ทั้งมือถือและ iPad
                  </p>
                </div>
              </li>
              <li className="flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
                <div>
                  <strong className="text-white">แถมฟรี 2: ต้นฉบับกฎหมายเต็ม 6 ฉบับ (ฉบับคลีน ไม่มีลายน้ำ)</strong>
                  <p className="text-slate-400">
                    ไฟล์ PDF กฎหมายฉบับสมบูรณ์ครบทั้ง 6 ฉบับ รวมให้โหลดง่ายในไฟล์ .zip เดียว
                  </p>
                </div>
              </li>
            </ul>
          </div>

          <div className="flex flex-wrap items-center gap-5 text-xs text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
              ชำระผ่าน Stripe PromptPay ปลอดภัย 100%
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Mail className="h-4 w-4 text-sky-400" />
              ส่งลิงก์ดาวน์โหลดเข้าอีเมลอัตโนมัติทันที
            </span>
          </div>
        </section>

        {/* Right: Checkout / QR / Download Card */}
        <section className="lg:col-span-5">
          <div className="rounded-3xl border border-white/15 bg-white text-slate-900 shadow-2xl overflow-hidden">
            {/* Step 1: Form */}
            {step === 'form' && (
              <form onSubmit={handleCreateQr} className="p-6 sm:p-7 space-y-5">
                <div className="border-b border-slate-100 pb-4">
                  <div className="text-xs font-bold uppercase tracking-wider text-indigo-600">
                    ขั้นตอนที่ 1 / 2 • กรอกข้อมูลรับไฟล์
                  </div>
                  <h2 className="mt-1 text-xl font-extrabold text-slate-900">
                    กรอกอีเมลเพื่อรับ QR Code ชำระเงิน
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    ไม่ต้องสมัครสมาชิก หลังสแกนจ่ายระบบส่งไฟล์เข้าอีเมลให้ทันที
                  </p>
                </div>

                <div className="space-y-4">
                  <div>
                    <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                      ชื่อ-นามสกุล หรือชื่อเล่น
                    </label>
                    <input
                      type="text"
                      required
                      value={buyerName}
                      onChange={(e) => setBuyerName(e.target.value)}
                      placeholder="เช่น สมชาย ใจดี"
                      className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                      อีเมลสำหรับรับไฟล์ PDF
                    </label>
                    <input
                      type="email"
                      required
                      value={buyerEmail}
                      onChange={(e) => setBuyerEmail(e.target.value)}
                      placeholder="name@gmail.com"
                      className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100"
                    />
                    <p className="mt-1.5 text-xs text-slate-500">
                      * ตรวจสอบตัวสะกดอีเมลให้ถูกต้อง เพื่อรับลิงก์ดาวน์โหลดอัตโนมัติ
                    </p>
                  </div>
                </div>

                <div className="rounded-xl bg-slate-50 p-4 text-sm">
                  <div className="flex items-center justify-between text-slate-600">
                    <span>ชุดสรุปกฎหมาย ก.พ. 2570 (ครบ 3 ไฟล์)</span>
                    <span className="font-semibold text-slate-900">89.00 ฿</span>
                  </div>
                  <div className="mt-2 flex items-center justify-between border-t border-slate-200 pt-2 text-base font-extrabold text-slate-900">
                    <span>ยอดชำระทั้งหมด</span>
                    <span className="text-indigo-700">89 บาท</span>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3.5 text-base font-bold text-white shadow-lg shadow-indigo-600/25 transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {loading ? (
                    <>
                      <RefreshCw className="h-5 w-5 animate-spin" />
                      กำลังสร้าง QR Code PromptPay...
                    </>
                  ) : (
                    <>
                      <QrCode className="h-5 w-5" />
                      สร้าง QR Code ชำระเงิน 89 บาท
                    </>
                  )}
                </button>

                <div className="flex items-center justify-center gap-1.5 text-xs text-slate-400">
                  <Lock className="h-3.5 w-3.5" />
                  รองรับทุกแอปธนาคารไทยผ่าน Thai QR PromptPay (Stripe)
                </div>
              </form>
            )}

            {/* Order Recovery Fallback (if browser closed or email missed) */}
            {step !== 'paid' && (
              <div className="border-t border-slate-100 bg-slate-50/70 px-6 py-4 sm:px-7">
                {!recoverOpen ? (
                  <button
                    type="button"
                    onClick={() => {
                      setRecoverOpen(true);
                      if (!recoverEmail && buyerEmail) setRecoverEmail(buyerEmail);
                    }}
                    className="w-full text-center text-xs font-semibold text-indigo-600 hover:text-indigo-800"
                  >
                    เคยจ่ายเงินแล้ว / ปิดหน้าจอก่อนหรือไม่ได้รับอีเมล? กดดึงลิงก์ดาวน์โหลดที่นี่ →
                  </button>
                ) : (
                  <form onSubmit={handleRecoverOrder} className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-700">
                        ค้นหาออเดอร์ที่ชำระเงินแล้วด้วยอีเมล
                      </span>
                      <button
                        type="button"
                        onClick={() => setRecoverOpen(false)}
                        className="text-[11px] font-semibold text-slate-400 hover:text-slate-600"
                      >
                        ปิด
                      </button>
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="email"
                        value={recoverEmail}
                        onChange={(e) => setRecoverEmail(e.target.value)}
                        placeholder="กรอกอีเมลที่ใช้สั่งซื้อ..."
                        className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-indigo-500"
                        required
                      />
                      <button
                        type="submit"
                        disabled={recovering}
                        className="shrink-0 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-60"
                      >
                        {recovering ? 'กำลังค้นหา...' : 'ดึงไฟล์เลย'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}

            {/* Step 2: Live PromptPay QR Code */}
            {step === 'qr' && order && (
              <div className="p-6 sm:p-7 space-y-5">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wider text-indigo-600">
                      ขั้นตอนที่ 2 / 2 • สแกนจ่ายด้วยแอปธนาคาร
                    </div>
                    <h2 className="mt-0.5 text-lg font-extrabold text-slate-900">
                      Thai QR PromptPay — {order.amountBaht || 89} บาท
                    </h2>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-800">
                    <RefreshCw className="h-3 w-3 animate-spin" />
                    รอชำระเงิน
                  </span>
                </div>

                <div className="flex flex-col items-center rounded-2xl border-2 border-indigo-100 bg-slate-50 p-5">
                  <div className="mb-2 rounded-full bg-[#113566] px-4 py-1 text-xs font-bold text-white">
                    THAI QR PAYMENT • PROMPTPAY
                  </div>
                  {order.qrImageUrl ? (
                    <img
                      src={order.qrImageUrl}
                      alt="PromptPay QR Code"
                      className="h-60 w-60 rounded-xl border border-slate-200 bg-white p-2 shadow-sm"
                    />
                  ) : (
                    <div className="flex h-60 w-60 items-center justify-center rounded-xl bg-white text-sm text-slate-400">
                      ไม่พบรูป QR Code
                    </div>
                  )}
                  <div className="mt-3 text-center">
                    <div className="text-2xl font-extrabold text-indigo-700">
                      ฿{Number(order.amountBaht || 89).toFixed(2)}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500">
                      ออเดอร์: <span className="font-mono font-semibold">{order.orderId}</span>
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500">
                      ส่งไฟล์ไปที่: <span className="font-semibold text-slate-700">{order.buyerEmail}</span>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl bg-sky-50 p-3.5 text-xs text-sky-900 leading-relaxed">
                  <strong>วิธีจ่ายบนมือถือ:</strong> แคปหน้าจอ QR นี้ แล้วเปิดแอปธนาคาร → กดสแกนจ่ายจากรูปภาพ
                  หลังโอนสำเร็จหน้านี้จะเด้งเป็นหน้าดาวน์โหลดอัตโนมัติภายใน 3–5 วินาทีครับ
                </div>

                <div className="flex flex-col gap-2.5">
                  <button
                    type="button"
                    onClick={() => checkOrderStatus(order.orderId, false)}
                    disabled={checking}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white transition hover:bg-emerald-700 disabled:opacity-60"
                  >
                    <RefreshCw className={`h-4 w-4 ${checking ? 'animate-spin' : ''}`} />
                    {checking ? 'กำลังตรวจสอบยอดโอน...' : 'โอนแล้ว? กดตรวจสอบสถานะทันที'}
                  </button>

                  {order.hostedInstructionsUrl && (
                    <a
                      href={order.hostedInstructionsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                    >
                      เปิดหน้า QR เต็มจอ (Stripe)
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}

                  <button
                    type="button"
                    onClick={handleStartNewOrder}
                    className="text-center text-xs font-medium text-slate-400 hover:text-slate-600 pt-1"
                  >
                    แก้ไขอีเมล / สร้างรายการใหม่
                  </button>
                </div>
              </div>
            )}

            {/* Step 3: Paid & Instant Download + Email Sent */}
            {step === 'paid' && order && (
              <div className="p-6 sm:p-7 space-y-5">
                <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 text-center">
                  <CheckCircle2 className="mx-auto h-11 w-11 text-emerald-600" />
                  <h2 className="mt-2 text-xl font-extrabold text-emerald-900">
                    ชำระเงินสำเร็จเรียบร้อย! 🎉
                  </h2>
                  <p className="mt-1 text-xs text-emerald-800">
                    ขอบคุณครับคุณ <strong>{order.buyerName}</strong> • ออเดอร์ {order.orderId}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700">
                  <div className="flex items-start gap-2">
                    <Mail className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
                    <div>
                      {order.emailSent ? (
                        <span>
                          ส่งลิงก์ดาวน์โหลดไปที่อีเมล <strong>{order.buyerEmail}</strong> เรียบร้อยแล้ว
                          (หากไม่พบในกล่องขาเข้า กรุณาเช็กใน Junk/Spam)
                        </span>
                      ) : (
                        <span>
                          สามารถกดดาวน์โหลดไฟล์ทั้งหมดจากปุ่มด้านล่างได้ทันที หรือกดปุ่มด้านล่างเพื่อส่งเข้าอีเมล{' '}
                          <strong>{order.buyerEmail}</strong>
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div className="text-sm font-bold text-slate-900">ดาวน์โหลดไฟล์ทั้งหมด (3 รายการ):</div>
                  {(order.files || []).map((f, idx) => (
                    <a
                      key={f.id}
                      href={f.downloadUrl}
                      className="flex items-center justify-between gap-3 rounded-xl border border-indigo-200 bg-indigo-50/70 px-4 py-3 text-left transition hover:bg-indigo-100"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-indigo-950">
                          {idx + 1}. {f.label}
                        </div>
                        <div className="truncate text-[11px] text-indigo-700/80">{f.filename}</div>
                      </div>
                      <Download className="h-5 w-5 shrink-0 text-indigo-600" />
                    </a>
                  ))}
                </div>

                <div className="flex flex-col gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleResendEmail}
                    disabled={resending}
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                  >
                    <Mail className="h-4 w-4" />
                    {resending ? 'กำลังส่งอีเมล...' : 'ส่งลิงก์เข้าอีเมลอีกครั้ง'}
                  </button>
                  <button
                    type="button"
                    onClick={handleStartNewOrder}
                    className="text-center text-xs font-medium text-slate-400 hover:text-slate-600 pt-1"
                  >
                    สั่งซื้อรายการใหม่
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
