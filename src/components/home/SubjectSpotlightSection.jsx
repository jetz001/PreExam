import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Plus } from 'lucide-react';
import { motion } from 'framer-motion';
import Lottie from 'lottie-react';
import publicService from '../../services/publicService';
import mathLottie from '../../assets/lotties/math.json';
import thaiLottie from '../../assets/lotties/thai.json';
import englishLottie from '../../assets/lotties/english.json';
import lawLottie from '../../assets/lotties/law.json';

const SUBJECTS = [
  {
    id: 'math',
    num: '01',
    title: 'คณิต & วิเคราะห์ฯ',
    passScore: 'เกณฑ์ผ่าน 60%',
    lottie: mathLottie,
    to: '/exam',
  },
  {
    id: 'thai',
    num: '02',
    title: 'ภาษาไทย',
    passScore: 'เกณฑ์ผ่าน 60%',
    lottie: thaiLottie,
    to: '/exam',
  },
  {
    id: 'english',
    num: '03',
    title: 'ภาษาอังกฤษ',
    passScore: 'เกณฑ์ผ่าน 50%',
    lottie: englishLottie,
    to: '/exam',
  },
  {
    id: 'law',
    num: '04',
    title: 'กฎหมาย ก.พ.',
    passScore: 'เกณฑ์ผ่าน 60%',
    lottie: lawLottie,
    to: '/exam',
  },
];

export default function SubjectSpotlightSection() {
  return (
    <section
      id="section-subjects"
      aria-label="คลังข้อสอบ ก.พ. 4 วิชาหลัก"
      style={{ backgroundColor: '#FC6A4B' }}
      className="relative z-10 w-full overflow-hidden px-4 sm:px-6 lg:px-8 py-16 sm:py-20 text-white"
    >
      <div className="mx-auto max-w-6xl">
        {/* Scroll-Reveal Header */}
        <motion.div
          initial={{ opacity: 0, y: 36 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          className="mb-10 flex flex-wrap items-end justify-between gap-4"
        >
          <div>
            <div
              className="mb-2 text-xs sm:text-sm font-extrabold uppercase tracking-[0.22em]"
              style={{ color: '#F8E852' }}
            >
              (03) · SUBJECTS
            </div>
            <h2
              className="m-0 font-black uppercase leading-[0.95] tracking-tight text-white"
              style={{
                fontSize: 'clamp(2.1rem, 4.5vw, 3.5rem)',
                fontFamily: "'Nunito','Sarabun',sans-serif",
              }}
            >
              คลังข้อสอบ ก.พ. 4 วิชาหลัก
            </h2>
          </div>

          <Link
            to="/exam"
            onClick={() =>
              publicService.logActivity?.('BTN_HOME_SUBJECTS_ALL', {
                section: 'subjects',
              })
            }
            className="inline-flex items-center gap-2.5 rounded-full border-2 border-white/75 bg-transparent px-5 py-2.5 text-sm sm:text-base font-black text-white transition-all hover:bg-white hover:text-[#101A5C]"
          >
            <span>เริ่มทำข้อสอบ</span>
            <ArrowRight size={17} />
          </Link>
        </motion.div>

        {/* 4 Staggered Scroll-Reveal Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {SUBJECTS.map(({ id, num, title, passScore, lottie, to }, idx) => (
            <motion.div
              key={id}
              initial={{ opacity: 0, y: 42, scale: 0.95 }}
              whileInView={{ opacity: 1, y: 0, scale: 1 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{
                duration: 0.5,
                delay: idx * 0.08,
                ease: [0.22, 1, 0.36, 1],
              }}
              className="flex"
            >
              <Link
                to={to}
                onClick={() =>
                  publicService.logActivity?.('BTN_HOME_SUBJECT_CARD', {
                    subject: id,
                  })
                }
                className="group flex w-full flex-col justify-between rounded-[26px] border-2 border-white/55 bg-white/[0.06] p-6 transition-all duration-300 hover:-translate-y-2 hover:border-white hover:bg-white/[0.15] hover:shadow-[0_24px_48px_rgba(16,26,92,0.22)]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="text-sm font-black tracking-widest tabular-nums"
                    style={{ color: '#F8E852' }}
                  >
                    {num}
                  </span>
                  <span className="rounded-full border border-white/40 bg-black/10 px-3 py-1 text-xs font-extrabold text-white">
                    {passScore}
                  </span>
                </div>

                <div className="my-5 flex h-36 w-full items-center justify-center">
                  <Lottie
                    animationData={lottie}
                    loop
                    autoplay
                    className="h-32 w-32 object-contain transition-transform duration-300 group-hover:scale-110"
                  />
                </div>

                <div className="flex items-end justify-between gap-3 border-t border-white/25 pt-4">
                  <h3
                    className="m-0 font-black text-white leading-snug"
                    style={{
                      fontSize: 'clamp(1.3rem, 2vw, 1.55rem)',
                      fontFamily: "'Nunito','Sarabun',sans-serif",
                    }}
                  >
                    {title}
                  </h3>
                  <span
                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full shadow-md transition-transform duration-300 group-hover:rotate-90 group-hover:scale-110"
                    style={{ backgroundColor: '#F8E852', color: '#101A5C' }}
                  >
                    <Plus size={20} strokeWidth={2.8} />
                  </span>
                </div>
              </Link>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
