import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import ReactQuill from 'react-quill-new';
import 'react-quill-new/dist/quill.snow.css';
import { Save, Shield, FileText } from 'lucide-react';
import toast from 'react-hot-toast';
import adminApi from '../../services/adminApi';

const LegalManager = () => {
    const queryClient = useQueryClient();
    const [content, setContent] = useState('');

    const { data: policyData, isLoading } = useQuery({
        queryKey: ['privacyPolicy'],
        queryFn: adminApi.getPrivacyPolicy
    });

    useEffect(() => {
        if (policyData && policyData.content) {
            setContent(policyData.content);
        }
    }, [policyData]);

    const updateMutation = useMutation({
        mutationFn: adminApi.updatePrivacyPolicy,
        onSuccess: () => {
            queryClient.invalidateQueries(['privacyPolicy']);
            toast.success('Privacy Policy updated successfully');
        },
        onError: () => toast.error('Failed to update Privacy Policy')
    });

    const handleSave = () => {
        updateMutation.mutate(content);
    };

    const formats = [
        'header',
        'bold', 'italic', 'underline', 'strike', 'blockquote',
        'list', 'indent',
        'link', 'image'
    ];

    const THAI_PDPA_TEMPLATE = `<h2>นโยบายการคุ้มครองข้อมูลส่วนบุคคล (Privacy Policy / PDPA)</h2>
<p><strong>เว็บไซต์ PreExam</strong> (<a href="https://preexam.pages.dev">https://preexam.pages.dev</a> และ <a href="https://preexam.online">https://preexam.online</a>) (“เรา” หรือ “ผู้ให้บริการ”) ให้ความสำคัญอย่างยิ่งต่อการคุ้มครองข้อมูลส่วนบุคคลของผู้ใช้งานทุกท่าน ตาม<strong>พระราชบัญญัติคุ้มครองข้อมูลส่วนบุคคล พ.ศ. 2562 (PDPA)</strong> นโยบายฉบับนี้อธิบายถึงวิธีการเก็บรวบรวม ใช้ เปิดเผย และดูแลรักษาความปลอดภัยของข้อมูลเมื่อท่านเข้าใช้งานแพลตฟอร์มซ้อมสอบออนไลน์ เกมอาเขต และร้านค้า Official ของเรา</p>
<p><em>อัปเดตล่าสุด: 16 ธันวาคม 2569</em></p>

<h3>1. ข้อมูลส่วนบุคคลที่เราเก็บรวบรวม</h3>
<ul>
<li><strong>ข้อมูลบัญชีและการยืนยันตัวตน:</strong> ชื่อที่แสดง (Display Name), ชื่อผู้ใช้งาน (Username), อีเมล (Email) และรูปโปรไฟล์ กรณีเข้าสู่ระบบด้วย Google Sign-In หรือสมัครสมาชิกโดยตรง</li>
<li><strong>ข้อมูลการใช้งาน การสอบ และเกมอาเขต:</strong> ประวัติการทำข้อสอบ, คะแนนสอบ, สถิติวิเคราะห์จุดอ่อน, คำถามที่บันทึกไว้, คะแนนโหมด Arcade และโพสต์/ความคิดเห็นในชุมชน</li>
<li><strong>ข้อมูลการสั่งซื้อและจัดส่งสินค้าดิจิทัล (/shop และ /ebook):</strong> ชื่อผู้สั่งซื้อ อีเมลสำหรับรับไฟล์ E-Book PDF/ลิงก์ดาวน์โหลด หมายเลขออเดอร์ และสถานะการชำระเงิน <em>(เราไม่จัดเก็บข้อมูลบัตรเครดิตหรือบัญชีธนาคารโดยตรง รายการ PromptPay QR ประมวลผลผ่าน Stripe)</em></li>
<li><strong>ข้อมูลทางเทคนิคและความปลอดภัย:</strong> IP Address, ข้อมูลเบราว์เซอร์/อุปกรณ์ และ Log การเข้าใช้งานระบบ</li>
</ul>

<h3>2. วัตถุประสงค์ในการประมวลผลข้อมูล</h3>
<ul>
<li>เพื่อให้บริการคลังข้อสอบ ห้องสอบกลุ่ม เกมอาเขต สมาชิก Premium Pass และการจัดส่งไฟล์ E-Book พร้อมระบบกู้คืนลิงก์ดาวน์โหลด</li>
<li>เพื่อยืนยันตัวตน ป้องกันการทุจริต และรักษาความปลอดภัยของระบบ</li>
<li>เพื่อตอบกลับข้อซักถามและให้ความช่วยเหลือผ่าน Support Ticket</li>
</ul>

<h3>3. การเปิดเผยข้อมูลต่อผู้ให้บริการภายนอก (Third-Party)</h3>
<ul>
<li><strong>Cloudflare (Pages, Workers, D1, R2):</strong> โครงสร้างพื้นฐานเว็บไซต์ ฐานข้อมูล และจัดเก็บไฟล์</li>
<li><strong>Stripe:</strong> ผู้ให้บริการรับชำระเงิน Thai QR PromptPay</li>
<li><strong>Resend และ Google Gmail (Apps Script):</strong> สำหรับจัดส่งอีเมลและไฟล์ E-Book ที่ท่านสั่งซื้อ</li>
<li><strong>Google Identity Services:</strong> สำหรับการเข้าสู่ระบบด้วยบัญชี Google</li>
<li>หน่วยงานราชการหรือคำสั่งศาลในกรณีที่กฎหมายกำหนด</li>
</ul>

<h3>4. สิทธิของเจ้าของข้อมูลส่วนบุคคล (ตาม PDPA)</h3>
<ul>
<li>สิทธิขอเข้าถึงและรับสำเนาข้อมูลส่วนบุคคลของท่าน</li>
<li>สิทธิขอแก้ไขข้อมูลให้ถูกต้อง เป็นปัจจุบัน</li>
<li>สิทธิขอให้ลบหรือทำลายข้อมูล (Right to be Forgotten)</li>
<li>สิทธิขอถอนความยินยอมในการประมวลผลข้อมูล</li>
</ul>

<h3>5. การติดต่อเรา</h3>
<p>หากมีข้อสงสัยหรือต้องการใช้สิทธิตาม PDPA สามารถติดต่อผู้ดูแลระบบได้ผ่านระบบ Support Ticket ภายในเว็บไซต์ หรือเพจ Facebook: PreExam</p>`;

    const loadTemplate = () => {
        if (window.confirm('คุณต้องการโหลดเทมเพลต PDPA ภาษาไทยหรือไม่? ข้อมูลเดิมในช่องข้อความจะถูกทับ')) {
            setContent(THAI_PDPA_TEMPLATE);
        }
    };

    const modules = {
        toolbar: [
            [{ 'header': [1, 2, 3, false] }],
            ['bold', 'italic', 'underline', 'strike', 'blockquote'],
            [{ 'list': 'ordered' }, { 'list': 'bullet' }, { 'indent': '-1' }, { 'indent': '+1' }],
            ['link', 'image'],
            ['clean']
        ],
    };

    if (isLoading) {
        return (
            <div className="space-y-6 animate-pulse" role="status" aria-label="กำลังโหลดนโยบายความเป็นส่วนตัว">
                <div className="h-24 rounded-2xl bg-slate-200/80" />
                <div className="h-96 rounded-2xl bg-slate-200/80" />
            </div>
        );
    }

    return (
        <div className="space-y-6 pb-8">
            {/* Executive Page Header */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 rounded-2xl bg-white/90 backdrop-blur-sm p-5 sm:p-6 border border-slate-200/80 shadow-sm">
                <div className="flex items-center gap-3.5 min-w-0">
                    <div className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-md shadow-indigo-500/20">
                        <Shield size={24} />
                    </div>
                    <div className="min-w-0">
                        <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight truncate">
                            นโยบายความเป็นส่วนตัว (Legal &amp; PDPA)
                        </h2>
                        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                            จัดการเนื้อหานโยบายคุ้มครองข้อมูลส่วนบุคคล (PDPA) และข้อกำหนดการใช้งานแพลตฟอร์ม
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                    <button
                        type="button"
                        onClick={loadTemplate}
                        className="inline-flex items-center gap-2 px-4 py-2.5 bg-slate-100 text-slate-700 border border-slate-200/80 rounded-xl hover:bg-slate-200/80 transition-colors text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                    >
                        <FileText size={16} className="text-indigo-600" />
                        <span>Load Thai PDPA Template</span>
                    </button>
                    <button
                        type="button"
                        onClick={handleSave}
                        disabled={updateMutation.isPending}
                        className="inline-flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white rounded-xl transition-all shadow-md shadow-indigo-500/20 disabled:opacity-50 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                    >
                        <Save size={17} />
                        <span>{updateMutation.isPending ? 'Saving...' : 'Save Changes'}</span>
                    </button>
                </div>
            </div>

            {/* Editor Card */}
            <div className="rounded-2xl bg-white/90 backdrop-blur-sm p-5 sm:p-6 border border-slate-200/80 shadow-sm">
                <div className="flex items-center justify-between mb-3">
                    <label className="block text-sm font-bold text-slate-800">Policy Content (Rich Text Editor)</label>
                    <span className="text-xs font-medium text-slate-500">รองรับ HTML มาตรฐานสำหรับแสดงผลบนหน้า /policy</span>
                </div>
                <div className="rounded-xl overflow-hidden [&_.ql-toolbar]:border-slate-200 [&_.ql-container]:border-slate-200 [&_.ql-container]:min-h-[420px] [&_.ql-editor]:min-h-[420px] [&_.ql-editor]:text-slate-900">
                    <ReactQuill
                        theme="snow"
                        value={content}
                        onChange={setContent}
                        modules={modules}
                        formats={formats}
                    />
                </div>
            </div>
        </div>
    );
};

export default LegalManager;
