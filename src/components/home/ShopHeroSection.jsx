import React, { useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpenCheck,
  Crown,
  Package,
  ShoppingBag,
} from 'lucide-react';
import { motion, useScroll, useTransform } from 'framer-motion';
import { OFFICIAL_PRODUCTS } from '../../data/officialProducts';
import publicService from '../../services/publicService';

function HeroProductVisual({ image, title, iconType, glowColor }) {
  if (image) {
    return (
      <div className="relative h-48 w-full overflow-hidden rounded-2xl border border-white/15 bg-black/25">
        <img
          src={image}
          alt={title}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
        />
      </div>
    );
  }

  const IconComp =
    iconType === 'crown' ? Crown : iconType === 'kit' ? Package : BookOpenCheck;

  return (
    <div className="relative flex h-48 w-full items-center justify-center overflow-hidden rounded-2xl border border-white/15 bg-black/25">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute h-36 w-36 rounded-full blur-2xl"
        style={{ background: glowColor }}
      />
      <div className="relative flex h-24 w-24 items-center justify-center rounded-3xl border border-white/30 bg-white/15 text-amber-300 shadow-[0_16px_40px_rgba(0,0,0,0.35)] backdrop-blur-md transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-3">
        <IconComp size={46} strokeWidth={2.1} />
      </div>
    </div>
  );
}

export default function ShopHeroSection() {
  const sectionRef = useRef(null);
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start end', 'end start'],
  });
  const card0Y = useTransform(scrollYProgress, [0.02, 0.22], [64, 0]);
  const card1Y = useTransform(scrollYProgress, [0.08, 0.28], [64, 0]);
  const card2Y = useTransform(scrollYProgress, [0.14, 0.34], [64, 0]);
  const card0Opacity = useTransform(scrollYProgress, [0.02, 0.2], [0.25, 1]);
  const card1Opacity = useTransform(scrollYProgress, [0.08, 0.26], [0.25, 1]);
  const card2Opacity = useTransform(scrollYProgress, [0.14, 0.32], [0.25, 1]);
  const cardMotions = [
    { y: card0Y, opacity: card0Opacity },
    { y: card1Y, opacity: card1Opacity },
    { y: card2Y, opacity: card2Opacity },
  ];

  const featuredProducts = OFFICIAL_PRODUCTS.filter((p) => p.featured).slice(0, 3);

  return (
    <section
      ref={sectionRef}
      id="section-official-shop"
      aria-label="สินค้า Official PreExam"
      className="relative z-10 w-full px-4 sm:px-6 lg:px-8 pb-16 pt-4"
    >
      <div className="mx-auto max-w-6xl">
        {/* Section Header */}
        <motion.div
          initial={{ opacity: 0, y: 28 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          className="mb-6 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3">
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-amber-300/35 bg-amber-400/15 text-amber-300 shadow-[0_0_24px_rgba(251,191,36,0.25)]">
              <ShoppingBag size={22} />
            </span>
            <h2
              className="m-0 font-black text-white tracking-tight"
              style={{
                fontSize: 'clamp(1.65rem, 3.2vw, 2.35rem)',
                fontFamily: "'Nunito','Sarabun',sans-serif",
              }}
            >
              สินค้า Official
            </h2>
          </div>

          <Link
            to="/shop"
            onClick={() =>
              publicService.logActivity?.('BTN_HOME_SHOP_ALL', {
                section: 'shop_hero',
              })
            }
            className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-4 py-2 text-sm sm:text-base font-extrabold text-white backdrop-blur-md transition-all hover:bg-white/20 hover:border-white/40"
          >
            <span>ดูสินค้าทั้งหมด</span>
            <ArrowRight size={17} />
          </Link>
        </motion.div>

        {/* Product Showcase Grid (Staggered Entrance -> Aligned at y: 0) */}
        <div
          className={`grid gap-5 ${
            featuredProducts.length <= 2
              ? 'mx-auto max-w-4xl grid-cols-1 md:grid-cols-2'
              : 'grid-cols-1 md:grid-cols-3'
          }`}
        >
          {featuredProducts.map((item, idx) => (
            <motion.div
              key={item.id}
              style={cardMotions[idx] || cardMotions[0]}
              whileHover={{ y: -8 }}
              className={`group relative overflow-hidden flex flex-col justify-between rounded-3xl border border-white/20 bg-gradient-to-br ${item.cardGradient} p-6 shadow-[0_20px_50px_rgba(10,4,32,0.55)] transition-colors duration-300 hover:border-white/45 will-change-transform`}
            >
              {/* Glass Shimmer Sweep on Hover */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/10 to-transparent transition-transform duration-700 group-hover:translate-x-full"
              />
              <div>
                <div className="mb-4 flex items-center justify-between">
                  <span
                    className={`inline-flex items-center rounded-full bg-gradient-to-r ${item.badgeColor} px-3.5 py-1 text-xs sm:text-sm font-black text-white shadow-md`}
                  >
                    <span>{item.badge}</span>
                  </span>
                </div>

                <HeroProductVisual
                  image={item.image}
                  title={item.title}
                  iconType={item.iconType}
                  glowColor={item.glowColor}
                />

                <h3
                  className="mt-5 mb-2 font-black text-white leading-snug"
                  style={{
                    fontSize: 'clamp(1.4rem, 2.3vw, 1.75rem)',
                    fontFamily: "'Nunito','Sarabun',sans-serif",
                  }}
                >
                  {item.title}
                </h3>
              </div>

              <div className="mt-4 border-t border-white/15 pt-4">
                <div className="mb-4 flex items-baseline gap-2.5">
                  <span className="text-3xl sm:text-4xl font-black text-amber-300">
                    ฿{item.price.toLocaleString()}
                  </span>
                  {item.originalPrice && (
                    <span className="text-sm font-bold text-white/45 line-through">
                      ฿{item.originalPrice.toLocaleString()}
                    </span>
                  )}
                  <span className="text-xs sm:text-sm font-bold text-white/75">
                    {item.unit}
                  </span>
                </div>

                <Link
                  to={item.to}
                  onClick={() =>
                    publicService.logActivity?.('BTN_HOME_SHOP_ITEM', {
                      productId: item.id,
                    })
                  }
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-300 via-yellow-400 to-amber-500 px-5 py-3.5 text-base sm:text-lg font-black text-[#1a0533] shadow-[0_8px_24px_rgba(251,191,36,0.38)] transition-all hover:-translate-y-0.5 hover:brightness-105 active:scale-[0.98]"
                >
                  <span>{item.ctaLabel}</span>
                  <ArrowRight size={18} />
                </Link>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
