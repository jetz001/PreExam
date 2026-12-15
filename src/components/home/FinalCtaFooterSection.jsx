import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ArrowUp, Rocket, UserPlus } from 'lucide-react';
import { motion } from 'framer-motion';
import Lottie from 'lottie-react';
import gradLottie from '../../assets/lotties/grad.json';
import partyLottie from '../../assets/lotties/party.json';
import publicService from '../../services/publicService';

const WORDMARK_LETTERS = [
  { char: 'P', color: '#FFFFFF' },
  { char: 'r', color: '#F8E852' },
  { char: 'e', color: '#F25AA8' },
  { char: 'E', color: '#205CFA' },
  { char: 'x', color: '#FC6A4B' },
  { char: 'a', color: '#FFFFFF' },
  { char: 'm', color: '#F8E852' },
];

export default function FinalCtaFooterSection() {
  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div id="section-final-cta" className="relative z-10 w-full">
      {/* Bright Yellow Oblo-Style CTA Band */}
      <section
        aria-label="เริ่มต้นใช้งาน PreExam"
        style={{ backgroundColor: '#F8E852', color: '#101A5C' }}
        className="relative overflow-hidden px-4 sm:px-6 lg:px-8 py-16 sm:py-24"
      >
        <motion.div
          initial={{ opacity: 0, x: -30 }}
          whileInView={{ opacity: 0.9, x: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          aria-hidden="true"
          className="pointer-events-none absolute -left-4 bottom-2 hidden md:flex h-52 w-52 items-end"
        >
          <Lottie animationData={gradLottie} loop autoplay className="h-full w-full" />
        </motion.div>

        <motion.div
          initial={{ opacity: 0, x: 30 }}
          whileInView={{ opacity: 0.9, x: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          aria-hidden="true"
          className="pointer-events-none absolute -right-4 bottom-2 hidden md:flex h-52 w-52 items-end"
        >
          <Lottie animationData={partyLottie} loop autoplay className="h-full w-full" />
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 36 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          className="relative z-10 mx-auto max-w-4xl text-center"
        >
          <div className="mb-3 text-xs sm:text-sm font-extrabold uppercase tracking-[0.22em] opacity-75">
            (05) · READY TO START
          </div>
          <h2
            className="m-0 font-black leading-[1.05] tracking-tight"
            style={{
              color: '#101A5C',
              fontSize: 'clamp(2.15rem, 4.8vw, 3.65rem)',
              fontFamily: "'Nunito','Sarabun',sans-serif",
            }}
          >
            พร้อมลุยสนามสอบ ก.พ. 70 แล้วหรือยัง?
          </h2>

          <div className="mt-9 flex flex-wrap items-center justify-center gap-4">
            <Link
              to="/exam"
              onClick={() =>
                publicService.logActivity?.('BTN_HOME_FINAL_EXAM', {})
              }
              style={{ backgroundColor: '#101A5C', color: '#FFFFFF' }}
              className="inline-flex items-center gap-2.5 rounded-full px-8 py-4 text-lg sm:text-xl font-black shadow-[0_14px_34px_rgba(16,26,92,0.28)] transition-all hover:-translate-y-0.5 hover:brightness-110"
            >
              <Rocket size={21} />
              <span>เริ่มซ้อมสอบฟรี</span>
              <ArrowRight size={20} />
            </Link>

            <Link
              to="/register"
              onClick={() =>
                publicService.logActivity?.('BTN_HOME_FINAL_REGISTER', {})
              }
              style={{ borderColor: '#101A5C', color: '#101A5C' }}
              className="inline-flex items-center gap-2.5 rounded-full border-2 bg-transparent px-8 py-4 text-lg sm:text-xl font-black transition-all hover:bg-[#101A5C] hover:text-white"
            >
              <UserPlus size={21} />
              <span>สมัครสมาชิกฟรี</span>
            </Link>
          </div>
        </motion.div>
      </section>

      {/* Deep Navy Oblo-Style Multi-Color Wordmark Footer */}
      <footer
        style={{ backgroundColor: '#101A5C' }}
        className="px-4 sm:px-6 lg:px-8 pt-14 pb-24 sm:pb-16 text-white"
      >
        <div className="mx-auto max-w-6xl">
          {/* Multi-Color Geometric PreExam Wordmark */}
          <div
            aria-label="PreExam"
            className="mb-10 flex flex-wrap items-baseline justify-between gap-4 select-none"
          >
            <div
              className="flex font-black tracking-tighter leading-none"
              style={{
                fontSize: 'clamp(3.2rem, 9vw, 6.8rem)',
                fontFamily: "'Nunito','Sarabun',sans-serif",
              }}
            >
              {WORDMARK_LETTERS.map((item, idx) => (
                <motion.span
                  key={idx}
                  initial={{ opacity: 0, y: 24 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{
                    duration: 0.4,
                    delay: idx * 0.04,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  style={{ color: item.color }}
                >
                  {item.char}
                </motion.span>
              ))}
            </div>

            <button
              type="button"
              onClick={scrollToTop}
              aria-label="กลับขึ้นด้านบน"
              style={{ backgroundColor: '#F8E852', color: '#101A5C' }}
              className="mr-16 sm:mr-20 inline-flex h-14 w-14 items-center justify-center rounded-full shadow-lg transition-transform duration-200 hover:-translate-y-1 hover:scale-105 cursor-pointer"
            >
              <ArrowUp size={24} strokeWidth={2.8} />
            </button>
          </div>

          {/* Bottom Bar */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/15 pt-6 text-sm font-bold text-white/75">
            <div className="flex flex-wrap items-center gap-6">
              <Link to="/news" className="hover:text-[#F8E852] transition-colors">
                ข่าวสอบราชการ
              </Link>
              <Link to="/shop" className="hover:text-[#F8E852] transition-colors">
                ร้านค้า Official
              </Link>
              <Link to="/contact" className="hover:text-[#F8E852] transition-colors">
                ติดต่อเรา
              </Link>
              <Link to="/faq" className="hover:text-[#F8E852] transition-colors">
                คำถามที่พบบ่อย
              </Link>
              <Link to="/policy" className="hover:text-[#F8E852] transition-colors">
                นโยบายความเป็นส่วนตัว
              </Link>
            </div>

            <div>© {new Date().getFullYear()} PreExam — แพลตฟอร์มฝึกทำข้อสอบออนไลน์</div>
          </div>
        </div>
      </footer>
    </div>
  );
}
