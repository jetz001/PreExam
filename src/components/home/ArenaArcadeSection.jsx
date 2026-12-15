import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { motion } from 'framer-motion';
import Lottie from 'lottie-react';
import publicService from '../../services/publicService';
import arenaLottie from '../../assets/lotties/arena.json';
import arcadeLottie from '../../assets/lotties/arcade.json';

export default function ArenaArcadeSection() {
  return (
    <section
      id="section-arena-arcade"
      aria-label="สนามสอบกลุ่มและอาเขต"
      style={{ backgroundColor: '#F5EEE4', color: '#101A5C' }}
      className="relative z-10 w-full overflow-hidden py-16 sm:py-20"
    >

      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        {/* Scroll-Reveal Header */}
        <motion.div
          initial={{ opacity: 0, y: 32 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          className="mb-10"
        >
          <div
            className="mb-2 text-xs sm:text-sm font-extrabold uppercase tracking-[0.22em]"
            style={{ color: '#FC6A4B' }}
          >
            (04) · LIVE ARENA & ARCADE
          </div>
          <h2
            className="m-0 font-black leading-[0.98] tracking-tight"
            style={{
              color: '#101A5C',
              fontSize: 'clamp(2.1rem, 4.5vw, 3.5rem)',
              fontFamily: "'Nunito','Sarabun',sans-serif",
            }}
          >
            สนามสอบกลุ่ม & อาเขต
          </h2>
        </motion.div>

        {/* 2 Scroll-Reveal Split Cards */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Card 1: Royal Blue */}
          <motion.div
            initial={{ opacity: 0, x: -32 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          >
            <Link
              to="/lobby"
              onClick={() =>
                publicService.logActivity?.('BTN_HOME_SECTION_LOBBY', {})
              }
              style={{ backgroundColor: '#205CFA' }}
              className="group grid h-full grid-cols-1 sm:grid-cols-12 overflow-hidden rounded-[22px] text-white shadow-[0_20px_50px_rgba(32,92,250,0.28)] transition-transform duration-300 hover:-translate-y-1.5"
            >
              <div className="sm:col-span-7 flex flex-col justify-between p-7 sm:p-8">
                <div>
                  <div
                    className="mb-4 border-b border-white/30 pb-3 text-xs font-extrabold uppercase tracking-[0.2em]"
                    style={{ color: '#F8E852' }}
                  >
                    LIVE MULTIPLAYER
                  </div>
                  <h3
                    className="m-0 font-black leading-tight text-white"
                    style={{
                      fontSize: 'clamp(1.75rem, 3vw, 2.35rem)',
                      fontFamily: "'Nunito','Sarabun',sans-serif",
                    }}
                  >
                    ห้องสอบกลุ่มเรียลไทม์
                  </h3>
                </div>

                <div className="mt-8 inline-flex w-fit items-center gap-2.5 rounded-full border-2 border-white px-5 py-2.5 text-sm sm:text-base font-black text-white transition-all group-hover:bg-white group-hover:text-[#101A5C]">
                  <span>เข้าห้องสอบกลุ่ม</span>
                  <ArrowRight size={18} />
                </div>
              </div>

              <div className="sm:col-span-5 flex items-center justify-center bg-black/15 p-6">
                <Lottie
                  animationData={arenaLottie}
                  loop
                  autoplay
                  className="h-44 w-44 transition-transform duration-300 group-hover:scale-110"
                />
              </div>
            </Link>
          </motion.div>

          {/* Card 2: Deep Navy */}
          <motion.div
            initial={{ opacity: 0, x: 32 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.55, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
          >
            <Link
              to="/arcade"
              onClick={() =>
                publicService.logActivity?.('BTN_HOME_SECTION_ARCADE', {})
              }
              style={{ backgroundColor: '#101A5C' }}
              className="group grid h-full grid-cols-1 sm:grid-cols-12 overflow-hidden rounded-[22px] text-white shadow-[0_20px_50px_rgba(16,26,92,0.3)] transition-transform duration-300 hover:-translate-y-1.5"
            >
              <div className="sm:col-span-7 flex flex-col justify-between p-7 sm:p-8">
                <div>
                  <div
                    className="mb-4 border-b border-white/25 pb-3 text-xs font-extrabold uppercase tracking-[0.2em]"
                    style={{ color: '#FC6A4B' }}
                  >
                    SPACE QUIZ & KART RALLY
                  </div>
                  <h3
                    className="m-0 font-black leading-tight text-white"
                    style={{
                      fontSize: 'clamp(1.75rem, 3vw, 2.35rem)',
                      fontFamily: "'Nunito','Sarabun',sans-serif",
                    }}
                  >
                    อาเขตมินิเกมความรู้
                  </h3>
                </div>

                <div
                  className="mt-8 inline-flex w-fit items-center gap-2.5 rounded-full border-2 px-5 py-2.5 text-sm sm:text-base font-black transition-all group-hover:bg-[#F8E852] group-hover:text-[#101A5C]"
                  style={{ borderColor: '#F8E852', color: '#F8E852' }}
                >
                  <span>ลุยโหมดอาเขต</span>
                  <ArrowRight size={18} />
                </div>
              </div>

              <div className="sm:col-span-5 flex items-center justify-center bg-white/[0.06] p-6">
                <Lottie
                  animationData={arcadeLottie}
                  loop
                  autoplay
                  className="h-44 w-44 transition-transform duration-300 group-hover:scale-110"
                />
              </div>
            </Link>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
