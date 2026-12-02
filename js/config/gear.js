/**
 * Full item catalog:
 *  - Equipment (equip one per slot): Rod, Reel, Line, Landing Net
 *  - Bait: free / reusable lures / consumable packs (each cast uses 1)
 *  - Groundbait "nests" (Ổ nhử): consumable, thrown onto the water to attract fish
 *  - Food & drinks: refill the angler's hunger / thirst / energy
 *
 * Stat property names are kept stable (castRange, control, hookBonus, reelPower, coolRate,
 * retrieveSpeed, strength, overloadGrace, biteSpeed, rarityBias ...) so physics code can use
 * the *equipped item* directly as `gearStats.rod`, `gearStats.line`, etc.
 */

const aff = (predator, bottom, omnivore, herbivore, plankton) => ({ predator, bottom, omnivore, herbivore, plankton });

export const DIET_META = Object.freeze({
  predator: { label: 'Cá săn mồi', icon: '🦈' },
  bottom: { label: 'Cá tầng đáy', icon: '🐟' },
  omnivore: { label: 'Cá ăn tạp', icon: '🐠' },
  herbivore: { label: 'Cá ăn thực vật', icon: '🌿' },
  plankton: { label: 'Cá nhỏ / phù du', icon: '✨' },
});

// ---------------------------------------------------------------------------
// RODS (14) – distinct classes, visual styles, blank wraps & zone specializations
// ---------------------------------------------------------------------------
export const ROD_ITEMS = [
  {
    id: 'rod_bamboo', icon: '🎋', rodClass: 'Cần Tre', visualStyle: 'bamboo',
    name: 'Cần Tre Cổ Điển', cost: 0, tag: 'Cơ bản · Cần Tre',
    description: 'Thân tre già đốt đều, cuốn mây thủ công — nhẹ nhàng, dẻo dai cho vùng nước gần bờ.',
    castRange: 0.66, control: 1.0, hookBonus: 0.0,
    rodColor: '#b98b4e', tipColor: '#e8c484', gripColor: '#5c3c1e', accentColor: '#d9a441',
  },
  {
    id: 'rod_handpole', icon: '🌿', rodClass: 'Cần Tay', visualStyle: 'bamboo',
    name: 'Cần Tay Trúc Mini', cost: 320, tag: 'Cần Tay · Dễ đóng',
    description: 'Cần tay trúc xanh siêu mảnh, cực nhạy: cửa sổ đóng cá rất rộng nhưng tầm quăng ngắn.',
    castRange: 0.5, control: 1.1, hookBonus: 0.5,
    rodColor: '#7ea850', tipColor: '#f1e3a1', gripColor: '#3f3520', accentColor: '#d4e157',
  },
  {
    id: 'rod_fiberglass', icon: '🎣', rodClass: 'Cần Đa Dụng', visualStyle: 'fiberglass',
    name: 'Cần Sợi Thủy Tinh', cost: 1100, tag: 'Đa dụng · Cán bần',
    description: 'Thân sợi thủy tinh xanh biển bóng loáng kèm cán gỗ bần êm tay, giảm giật tốt ở tầng trung.',
    castRange: 0.78, control: 1.18, hookBonus: 0.14,
    rodColor: '#2d84a6', tipColor: '#9be4ff', gripColor: '#b07b4a', accentColor: '#e2e8f0',
  },
  {
    id: 'rod_carp_master', icon: '🎏', rodClass: 'Cần Đài', visualStyle: 'carp_pole',
    name: 'Cần Đài Săn Chép Hoàng Kim', cost: 1650, tag: 'Cần Đài · Chuyên hồ',
    description: 'Sơn mài đỏ thẫm khảm chỉ vàng truyền thống: ở Hồ Tĩnh & Hồ Sen Vàng tăng mạnh kiểm soát và đóng cá!',
    castRange: 0.74, control: 1.28, hookBonus: 0.42,
    zoneBonus: {
      calm_lake: { control: 1.16, hookBonus: 1.2 },
      stocked_pond: { control: 1.18, hookBonus: 1.25 },
    },
    rodColor: '#8c1d2b', tipColor: '#fde047', gripColor: '#261414', accentColor: '#f59e0b',
  },
  {
    id: 'rod_ice', icon: '❄️', rodClass: 'Cần Băng', visualStyle: 'frost_ice',
    name: 'Cần Câu Băng Pha Lê', cost: 2200, tag: 'Cần Băng · Hồ Băng',
    description: 'Thân hợp kim lạnh ánh băng trắng: ở Hồ Băng tầm quăng ×1.3 và kiểm soát ×1.25.',
    castRange: 0.6, control: 1.35, hookBonus: 0.4,
    zoneBonus: { frozen_lake: { castRange: 1.3, control: 1.25 } },
    rodColor: '#6bb8eb', tipColor: '#ffffff', gripColor: '#1e3552', accentColor: '#bae6fd',
  },
  {
    id: 'rod_ultralight_lure', icon: '⚡', rodClass: 'Cần Lure UL', visualStyle: 'lure_sport',
    name: 'Cần Lure Thể Thao UL', cost: 2900, tag: 'Cần Lure · Sông Suối',
    description: 'Thiết kế cán hở EVA đen-đỏ cực nhạy cho lối rê Lure (X)! Bonus lớn ở Khúc Sông & Suối Đầu Nguồn.',
    castRange: 0.84, control: 1.32, hookBonus: 0.46,
    zoneBonus: {
      river_bend: { control: 1.18 },
      mountain_stream: { control: 1.2, castRange: 1.12 },
    },
    rodColor: '#1e2430', tipColor: '#fb7185', gripColor: '#11141c', accentColor: '#f43f5e',
  },
  {
    id: 'rod_carbon', icon: '🖤', rodClass: 'Cần Carbon', visualStyle: 'carbon_pro',
    name: 'Cần Carbon X-Weave Siêu Nhẹ', cost: 4500, tag: 'Cần Carbon · Cao cấp',
    description: 'Đan sợi Carbon chéo X-Weave siêu nhẹ với khoen titan, chạm tới vùng nước sâu dễ dàng.',
    castRange: 0.9, control: 1.38, hookBonus: 0.28,
    rodColor: '#2b3240', tipColor: '#ff7043', gripColor: '#181c24', accentColor: '#fb923c',
  },
  {
    id: 'rod_swamp_crusher', icon: '🐊', rodClass: 'Cần Đáy', visualStyle: 'swamp_heavy',
    name: 'Cần Kevlar Phá Đầm', cost: 5800, tag: 'Cần Đáy · Đầm Mặn',
    description: 'Bọc sợi Kevlar rằn ri siêu lì cùng khoen đồng đúc, chuyên lôi cá đáy khủng khỏi rễ đước!',
    castRange: 0.86, control: 1.54, hookBonus: 0.24,
    zoneBonus: {
      mangrove_swamp: { control: 1.24, castRange: 1.12 },
      river_bend: { control: 1.12 },
    },
    rodColor: '#43593a', tipColor: '#d9f99d', gripColor: '#252e1e', accentColor: '#d97706',
  },
  {
    id: 'rod_surf', icon: '🌊', rodClass: 'Cần Surf', visualStyle: 'surf_gold',
    name: 'Cần Surf Biển Tầm Xa', cost: 7500, tag: 'Cần Surf · Chuyên biển',
    description: 'Cần biển 3 khúc ánh xanh ngọc & vàng sâm-panh, quăng xa tối đa! Tăng kiểm soát ở mọi map nước mặn.',
    castRange: 1.0, control: 1.3, hookBonus: 0.1,
    zoneBonus: {
      coastal_pier: { control: 1.15 },
      deep_ocean: { control: 1.15 },
      mangrove_swamp: { control: 1.1 },
    },
    rodColor: '#156a8a', tipColor: '#ffe066', gripColor: '#102030', accentColor: '#fcd34d',
  },
  {
    id: 'rod_heavy', icon: '⚓', rodClass: 'Cần Trolling', visualStyle: 'trolling_steel',
    name: 'Cần Trolling Hạng Nặng', cost: 11000, tag: 'Cần Trolling · Cá khủng',
    description: 'Cốt thép đỏ rượu kèm khoen con lăn hạng nặng, triệt tiêu lực giật tàn bạo của cá mập & cá kiếm.',
    castRange: 0.82, control: 1.85, hookBonus: 0.05,
    rodColor: '#692229', tipColor: '#ffb703', gripColor: '#1c1214', accentColor: '#f59e0b',
  },
  {
    id: 'rod_titan', icon: '🔱', rodClass: 'Cần Titan', visualStyle: 'titan_ocean',
    name: 'Cần Titan Hải Vương', cost: 15000, tag: 'Cần Titan · Tối thượng',
    description: 'Hợp kim Titan hàng hải xanh thẫm nạm khoen vàng, vươn tối đa mặt nước với độ ổn định đỉnh cao.',
    castRange: 1.0, control: 1.62, hookBonus: 0.42,
    rodColor: '#1e4273', tipColor: '#ffd166', gripColor: '#132036', accentColor: '#38bdf8',
  },
  {
    id: 'rod_dragon_emperor', icon: '🔥', rodClass: 'Cần Huyền Thoại', visualStyle: 'dragon_flame',
    name: 'Cần Long Lân Hỏa Diễm', cost: 19500, tag: 'Huyền thoại · Vảy Rồng',
    description: 'Khắc vảy rồng hắc diện thạch viền vàng rực, ngọn cần phát ánh lửa hồng — cân bằng hoàn hảo để săn Boss!',
    castRange: 1.0, control: 1.82, hookBonus: 0.48,
    rodColor: '#7f1d1d', tipColor: '#fef08a', gripColor: '#1c0f0f', accentColor: '#f97316', glowColor: 'rgba(251, 146, 60, 0.72)',
  },
  {
    id: 'rod_celestial_king', icon: '🌌', rodClass: 'Cần Thần Thoại', visualStyle: 'celestial_star',
    name: 'Cần Tinh Vân Ngân Hà', cost: 28000, tag: 'Thần thoại · Đỉnh cao',
    description: 'Siêu phẩm tinh thể ngân hà tím-ngọc phát sáng dịu, hấp thụ mọi cú vùng vẫy của thủy quái đại dương!',
    castRange: 1.0, control: 1.92, hookBonus: 0.52,
    rodColor: '#3b2478', tipColor: '#67e8f9', gripColor: '#171033', accentColor: '#e879f9', glowColor: 'rgba(192, 132, 252, 0.78)',
  },
  {
    id: 'rod_ancient_relic', icon: '✨', rodClass: 'Cần Cổ Đại', visualStyle: 'ancient_relic',
    name: '✨ Cần Thủy Thần Cổ Đại', cost: 99999, secretUnlock: true, tag: 'Kho báu 5/5',
    description: 'Mở khóa miễn phí khi sưu tầm đủ 5 Mảnh Cổ Vật từ Rương Kho Báu & Chai Thư Đáy Hồ!',
    castRange: 1.0, control: 1.95, hookBonus: 0.55,
    rodColor: '#0e7490', tipColor: '#fef08a', gripColor: '#3b0764', accentColor: '#5eead4', glowColor: 'rgba(103, 232, 249, 0.85)',
  },
];

// ---------------------------------------------------------------------------
// REELS (5)
// ---------------------------------------------------------------------------
export const REEL_ITEMS = [
  { id: 'reel_basic', name: 'Máy Quay Cơ Bản', cost: 0, tag: 'Cơ bản', description: 'Ổn định cho các loài cá nhỏ và trung bình.', reelPower: 1.0, coolRate: 1.0, retrieveSpeed: 1.0 },
  { id: 'reel_bearing', name: 'Máy Câu Bạc Đạn', cost: 1000, tag: 'Mượt', description: 'Vòng bi trơn tru giúp kéo nhanh và hạ lực căng mượt hơn.', reelPower: 1.24, coolRate: 1.22, retrieveSpeed: 1.2 },
  { id: 'reel_highspeed', name: 'Máy Đứng Tốc Độ Cao', cost: 4000, tag: 'Tốc độ', description: 'Tỉ số truyền lớn giúp ép cá nhanh mệt trong pha giằng co.', reelPower: 1.52, coolRate: 1.46, retrieveSpeed: 1.45 },
  { id: 'reel_baitcaster', name: 'Máy Ngang Chuyên Nghiệp', cost: 6800, tag: 'Phanh êm', description: 'Hệ phanh từ tính hạ lực căng cực nhanh khi bạn nhả tay.', reelPower: 1.4, coolRate: 1.95, retrieveSpeed: 1.3 },
  { id: 'reel_electric', name: 'Máy Điện Thủy Lực', cost: 14000, tag: 'Tối thượng', description: 'Lực kéo áp đảo cùng phanh hãm thông minh cho thủy quái đại dương.', reelPower: 1.88, coolRate: 1.75, retrieveSpeed: 1.75 },
];

// ---------------------------------------------------------------------------
// LINES (7)
// ---------------------------------------------------------------------------
export const LINE_ITEMS = [
  { id: 'line_nylon', name: 'Cước Nylon Phổ Thông', cost: 0, tag: 'Cơ bản', description: 'Chịu tải cơ bản, cần nhả dây khi cá vùng mạnh.', strength: 1.0, overloadGrace: 0.65, spoolLimit: 1.18, stealth: 1.0 },
  { id: 'line_mono', name: 'Cước Siêu Mảnh', cost: 650, tag: 'Tàng hình', description: 'Cực mảnh nên cá rất dễ cắn mồi nhưng chịu tải kém hơn.', strength: 0.85, overloadGrace: 0.55, spoolLimit: 1.1, stealth: 1.28 },
  { id: 'line_fluoro', name: 'Dây Fluorocarbon', cost: 900, tag: 'Bền & kín', description: 'Gần như trong suốt dưới nước, bền chắc và ít co giãn.', strength: 1.28, overloadGrace: 0.9, spoolLimit: 1.32, stealth: 1.12 },
  { id: 'line_braid', name: 'Dây Dù Bện PE', cost: 3800, tag: 'Siêu bền', description: 'Sợi bện siêu bền, chịu được những cú bứt tốc dữ dội (dễ bị cá nhìn thấy).', strength: 1.6, overloadGrace: 1.18, spoolLimit: 1.48, stealth: 0.95 },
  {
    id: 'line_ice', name: 'Cước Chịu Lạnh', cost: 2800, tag: 'Chuyên hồ băng',
    description: 'Không giòn khi đóng băng: ở Hồ Băng chịu tải ×1.25 và chống đứt ×1.2.',
    strength: 1.45, overloadGrace: 1.05, spoolLimit: 1.4, stealth: 1.15,
    zoneBonus: { frozen_lake: { strength: 1.25, overloadGrace: 1.2 } },
  },
  { id: 'line_steel', name: 'Dây Cáp Thép Chống Cắn', cost: 5200, tag: 'Chống răng', description: 'Không bị cá răng sắc cắn đứt, chịu quá tải rất lâu nhưng cá dễ nhận ra.', strength: 1.85, overloadGrace: 1.6, spoolLimit: 1.5, stealth: 0.7 },
  { id: 'line_crystal', name: 'Cáp Tinh Thể Siêu Bền', cost: 12500, tag: 'Tối thượng', description: 'Ngưỡng chịu tải tối thượng, sinh ra để chinh phục cá huyền thoại.', strength: 2.02, overloadGrace: 1.52, spoolLimit: 1.65, stealth: 0.9 },
];

// ---------------------------------------------------------------------------
// LANDING NETS (5) – capacity = max fish weight (kg) that can be lifted safely
// ---------------------------------------------------------------------------
export const NET_ITEMS = [
  { id: 'net_none', name: 'Không có vợt (nhấc tay)', cost: 0, tag: 'Mặc định', description: 'Chỉ nhấc được cá nhỏ. Cá nặng có thể tuột khỏi lưỡi khi kéo lên bờ.', capacityKg: 5, netSize: 0 },
  { id: 'net_small', name: 'Vợt Tay Nhỏ', cost: 750, tag: 'Cá vừa', description: 'Vợt lưới nhỏ gọn cho cá cỡ vừa.', capacityKg: 12, netSize: 0.5 },
  { id: 'net_large', name: 'Vợt Khung Lớn', cost: 3000, tag: 'Cá lớn', description: 'Khung nhôm rộng, nâng gọn cá lớn nước ngọt.', capacityKg: 32, netSize: 0.75 },
  { id: 'net_gaff', name: 'Vợt Cán Dài + Móc Câu', cost: 9000, tag: 'Cá khổng lồ', description: 'Cán dài kèm móc gaff, dành cho cá biển nặng hàng chục ký.', capacityKg: 95, netSize: 0.9 },
  { id: 'net_crane', name: 'Cần Cẩu Vớt Cá Mini', cost: 24000, tag: 'Thủy quái', description: 'Nâng được mọi thủy quái đại dương.', capacityKg: 500, netSize: 1.0 },
];

// ---------------------------------------------------------------------------
// BAITS (18) – kind: free | reusable | consumable (one used per cast)
// maxNibbles: how many fish nibbles this bait survives before being stripped off the hook (Infinity = never lost!)
// dietAffinity multiplies the spawn weight of fish with that diet.
// ---------------------------------------------------------------------------
export const BAIT_ITEMS = [
  { id: 'bait_bread', icon: '🍞', kind: 'free', name: 'Cơm Nguội / Bánh Mì Vụn', cost: 0, maxNibbles: 3, tag: 'Miễn phí', description: 'Mồi vô hạn miễn phí, khá mềm nên cá rỉa 3 lần sẽ rã mất mồi.', biteSpeed: 0.9, rarityBias: 0.0, dietAffinity: aff(0.5, 0.8, 1.1, 1.25, 1.0) },
  { id: 'bait_worm', icon: '🪱', kind: 'consumable', name: 'Giun Đất', cost: 60, packSize: 10, maxNibbles: 6, tag: 'Gói 10', description: 'Mồi kinh điển, thân giun dai chịu được tới 6 lần rỉa.', biteSpeed: 1.15, rarityBias: 0.1, dietAffinity: aff(0.9, 1.5, 1.4, 0.7, 1.0) },
  { id: 'bait_shrimp', icon: '🦐', kind: 'consumable', name: 'Tép / Tôm Tươi', cost: 160, packSize: 8, maxNibbles: 5, tag: 'Gói 8', description: 'Mùi tanh hấp dẫn nhiều loài, thịt tép mềm chịu được 5 lần rỉa.', biteSpeed: 1.3, rarityBias: 0.3, dietAffinity: aff(1.2, 1.1, 1.3, 0.6, 1.4) },
  { id: 'bait_dough', icon: '🍪', kind: 'consumable', name: 'Bột Thính Cá Chép', cost: 140, packSize: 10, maxNibbles: 4, tag: 'Gói 10', description: 'Viên bột thơm ngọt – cá chép, trắm, koi mê tít (chịu 4 lần rỉa).', biteSpeed: 1.2, rarityBias: 0.35, dietAffinity: aff(0.3, 1.1, 1.3, 1.9, 0.6) },
  { id: 'bait_minnow', icon: '🐟', kind: 'consumable', name: 'Cá Con Sống', cost: 360, packSize: 6, maxNibbles: 7, tag: 'Gói 6', description: 'Dụ cá săn mồi lớn rất hiệu quả, chắc mồi chịu được 7 lần rỉa.', biteSpeed: 1.35, rarityBias: 0.55, dietAffinity: aff(2.2, 0.7, 0.9, 0.15, 0.3) },
  { id: 'bait_squid', icon: '🦑', kind: 'consumable', name: 'Mực / Cá Cắt Khúc', cost: 560, packSize: 6, maxNibbles: 8, tag: 'Gói 6', description: 'Mồi mực siêu dai (chịu tới 8 lần rỉa), nặng mùi cho cá săn mồi & cá đáy lớn.', biteSpeed: 1.45, rarityBias: 0.7, dietAffinity: aff(1.9, 1.6, 1.1, 0.2, 0.5) },
  { id: 'lure_spinner', icon: '🌀', kind: 'reusable', name: 'Mồi Giả Xoay (dùng lại)', cost: 2000, maxNibbles: Infinity, tag: 'Dùng nhiều lần', description: 'Mồi kim loại xoay lấp lánh, không bao giờ bị cá rỉa mất mồi.', biteSpeed: 1.4, rarityBias: 0.45, dietAffinity: aff(1.9, 0.5, 0.8, 0.2, 0.8) },
  { id: 'lure_glow', icon: '✨', kind: 'reusable', name: 'Mồi Giả Phát Quang (dùng lại)', cost: 6000, maxNibbles: Infinity, tag: 'Dùng nhiều lần', description: 'Phát sáng sinh học siêu bền, không bị cá rỉa mất mồi.', biteSpeed: 1.55, rarityBias: 0.75, dietAffinity: aff(1.7, 1.2, 1.2, 0.5, 1.3) },
  {
    id: 'bait_golden', icon: '🏅', kind: 'consumable', name: 'Mồi Hoàng Kim Huyền Bí', cost: 1800, packSize: 5, maxNibbles: 7, tag: 'Gói 5',
    description: 'Tinh chất quý hiếm dẻo dai (chịu 7 lần rỉa) đánh thức cá Huyền thoại ẩn sâu.', biteSpeed: 1.82, rarityBias: 0.95, dietAffinity: aff(1.3, 1.3, 1.3, 1.3, 1.3),
  },
  {
    id: 'bait_live_fish', icon: '🐟', kind: 'consumable', craftOnly: true, name: 'Cá Mồi Sống (Chế tạo)', cost: 640, packSize: 3, maxNibbles: 7, tag: 'Chế tạo · Bếp',
    description: 'Chế từ cá nhỏ trong Rọng tại Bếp lửa (O). Bám lưỡi chắc (chịu 7 lần rỉa), hút cá săn mồi cực đại!', biteSpeed: 1.5, rarityBias: 0.65, dietAffinity: aff(2.6, 1.1, 1.0, 0.15, 0.2),
  },
  {
    id: 'bait_fermented', icon: '🥣', kind: 'consumable', craftOnly: true, name: 'Mồi Ủ Đậm Đặc (Chế tạo)', cost: 600, packSize: 3, maxNibbles: 5, tag: 'Chế tạo · Bếp',
    description: 'Ủ cá cùng Ổ thính tại Bếp lửa (O). Dẻo quánh chịu 5 lần rỉa, kéo cá chép & cá đáy cực nhanh!', biteSpeed: 1.55, rarityBias: 0.58, dietAffinity: aff(0.7, 2.2, 1.7, 2.2, 1.0),
  },
  {
    id: 'bait_boss_lure', icon: '💎', kind: 'consumable', craftOnly: true, name: 'Mồi Vua Thủy Quái (Chế tạo)', cost: 2200, packSize: 1, maxNibbles: 9, tag: 'Triệu hồi Boss',
    description: 'Tinh chế đặc biệt cực bền (chịu tới 9 lần rỉa) — triệu hồi 8 Thủy Quái ở 8 hồ!', biteSpeed: 1.75, rarityBias: 1.05, bossBoost: 3.0, dietAffinity: aff(1.8, 1.8, 1.5, 1.5, 1.0),
  },
  {
    id: 'bait_coconut_dough', icon: '🥥', kind: 'consumable', craftOnly: true, name: 'Bột Dừa Trộn Cơm (Tự pha)', cost: 260, packSize: 5, maxNibbles: 4, tag: 'Pha chế · Chép',
    description: 'Pha từ Bánh Mì + Nước Dừa tại Bếp (O). Bột mềm thơm béo (chịu 4 lần rỉa) — cá Chép, Trắm, Koi cực mê!', biteSpeed: 1.38, rarityBias: 0.42, dietAffinity: aff(0.25, 1.2, 1.4, 2.35, 0.7),
  },
  {
    id: 'bait_fruit_sweet', icon: '🍓', kind: 'consumable', craftOnly: true, name: 'Mồi Trái Cây Lên Men (Tự pha)', cost: 340, packSize: 5, maxNibbles: 4, tag: 'Pha chế · Thơm ngọt',
    description: 'Ủ Trái Cây Tươi + Cơm Hộp tại Bếp (O). Vị chua ngọt dậy mùi (chịu 4 lần rỉa), kéo cá hồ cỡ lớn!', biteSpeed: 1.44, rarityBias: 0.5, dietAffinity: aff(0.35, 1.35, 1.85, 2.5, 1.1),
  },
  {
    id: 'bait_spicy_worm', icon: '🌶️', kind: 'consumable', craftOnly: true, name: 'Giun Ủ Mì Cay (Tự pha)', cost: 420, packSize: 4, maxNibbles: 6, tag: 'Pha chế · Cá đáy',
    description: 'Trộn Giun Đất + Mì Ly Nóng tại Bếp (O). Dai chắc chịu 6 lần rỉa — chuyên trị Cá Trê, Cá Lăng, Cá Tầm!', biteSpeed: 1.48, rarityBias: 0.56, dietAffinity: aff(1.15, 2.55, 1.55, 0.5, 0.8),
  },
  {
    id: 'bait_garlic_shrimp', icon: '🧄', kind: 'consumable', craftOnly: true, name: 'Tép Ủ Hương Đêm (Tự pha)', cost: 580, packSize: 4, maxNibbles: 5, tag: 'Pha chế · Câu đêm',
    description: 'Ngâm Tép Tươi + Cà Phê Sữa tại Bếp (O). Chịu 5 lần rỉa, +30% tỷ lệ cá hiếm lúc Hoàng hôn & Đêm!', biteSpeed: 1.56, rarityBias: 0.68, nightRarityBoost: 1.3, dietAffinity: aff(1.6, 1.85, 1.75, 0.6, 1.5),
  },
  {
    id: 'bait_blood_chum', icon: '🩸', kind: 'consumable', craftOnly: true, name: 'Mồi Máu Biển Đậm Đặc (Tự pha)', cost: 920, packSize: 4, maxNibbles: 8, tag: 'Pha chế · Săn mồi',
    description: 'Băm Mực Cắt Khúc + cá tươi tại Bếp (O). Cực dai chịu 8 lần rỉa — hút Cá Mập, Cá Kiếm, Cá Ngừ!', biteSpeed: 1.66, rarityBias: 0.86, dietAffinity: aff(2.9, 1.7, 1.0, 0.1, 0.2),
  },
  {
    id: 'bait_energy_elixir', icon: '⚡', kind: 'consumable', craftOnly: true, name: 'Mồi Tẩm Tăng Lực Siêu Tốc (Tự pha)', cost: 780, packSize: 3, maxNibbles: 6, tag: 'Pha chế · Cắn siêu nhanh',
    description: 'Pha Nước Tăng Lực + Thanh Năng Lượng + Ổ thính tại Bếp (O). Chịu 6 lần rỉa, cắn ×1.95 nhanh nhất game!', biteSpeed: 1.95, rarityBias: 0.78, dietAffinity: aff(1.5, 1.5, 1.5, 1.5, 1.5),
  },
  {
    id: 'bait_vermicompost', icon: '🪱', kind: 'consumable', craftOnly: true, name: 'Mồi Trùn Quế Siêu Cấp (Nông trại VAC)', cost: 820, packSize: 5, maxNibbles: 7, tag: 'Nông trại · Cá hiếm',
    description: 'Nuôi từ Phân Hữu Cơ & Lúa Mạch tại Xưởng Nông Trại 3D (B). Chịu 7 lần rỉa, tăng mạnh cá Hiếm & Huyền thoại!', biteSpeed: 1.72, rarityBias: 0.92, dietAffinity: aff(1.8, 2.2, 2.0, 1.3, 1.7),
  },
];

// ---------------------------------------------------------------------------
// SPECIALIZED FLOATS (5) – luminous night LED, sensitive peacock quill & storm stabilizer
// ---------------------------------------------------------------------------
export const FLOAT_ITEMS = [
  {
    id: 'float_basic', icon: '🔴', name: 'Phao Nứa Truyền Thống', cost: 0, tag: 'Cơ bản',
    description: 'Phao cầu đỏ trắng cổ điển, phù hợp mọi hồ nước tĩnh.',
    topColor: '#ef4444', bottomColor: '#f8fafc', glowColor: null,
    nibbleSense: false, hookBonus: 0, waveDamp: 1.0, currentDamp: 1.0, nightBiteMult: 1.0, nightRarityBoost: 1.0,
  },
  {
    id: 'float_peacock', icon: '🪶', name: 'Phao Lông Công Siêu Nhạy', cost: 550, tag: 'Nhạy rỉa giả',
    description: 'Cực nhạy sóng nhỏ: báo rõ tín hiệu "~ rỉa giả" tránh giật sớm & tăng +0.25s đóng cá!',
    topColor: '#f59e0b', bottomColor: '#0f766e', glowColor: null,
    nibbleSense: true, hookBonus: 0.25, waveDamp: 0.9, currentDamp: 0.9, nightBiteMult: 1.05, nightRarityBoost: 1.05,
  },
  {
    id: 'float_led_green', icon: '💚', name: 'Phao LED Dạ Quang Xanh', cost: 1100, tag: 'Câu đêm',
    description: 'Đèn LED xanh ngọc sáng rực ban đêm, thu hút cá ăn đêm (+28% tỷ lệ hiếm lúc tối).',
    topColor: '#10b981', bottomColor: '#ecfdf5', glowColor: '#34d399',
    nibbleSense: true, hookBonus: 0.15, waveDamp: 0.85, currentDamp: 0.85, nightBiteMult: 1.15, nightRarityBoost: 1.28,
  },
  {
    id: 'float_led_red', icon: '❤️‍🔥', name: 'Phao LED Lửa Đỏ Cực Sáng', cost: 1800, tag: 'Đêm & Mưa',
    description: 'Phát quang đỏ rực xuyên mưa đêm: +22% cắn nhanh & +32% tỷ lệ hiếm ban đêm!',
    topColor: '#f43f5e', bottomColor: '#fff1f2', glowColor: '#fb7185',
    nibbleSense: true, hookBonus: 0.22, waveDamp: 0.78, currentDamp: 0.78, nightBiteMult: 1.22, nightRarityBoost: 1.32,
  },
  {
    id: 'float_storm_pro', icon: '⚓', name: 'Phao Chống Sóng Đại Dương', cost: 3200, tag: 'Chống sóng',
    description: 'Đầu nặng ổn định sóng lớn & gió biển (giảm 72% rung lắc phao) + LED xanh lam sáng rõ!',
    topColor: '#0284c7', bottomColor: '#e0f2fe', glowColor: '#38bdf8',
    nibbleSense: true, hookBonus: 0.28, waveDamp: 0.28, currentDamp: 0.32, nightBiteMult: 1.18, nightRarityBoost: 1.25,
    zoneBonus: { coastal_pier: { nightRarityBoost: 1.15 }, deep_ocean: { nightRarityBoost: 1.2 }, river_bend: { currentDamp: 0.5 } },
  },
];

// ---------------------------------------------------------------------------
// SPECIAL TACTICAL TOOLS (buy once, permanently active!)
// ---------------------------------------------------------------------------
export const TOOL_ITEMS = [
  {
    id: 'tool_rod_stand', icon: '🔔', name: 'Giá Gác Cần Đôi (Câu 2 cần)', cost: 1200, tag: 'Câu 2 cần',
    description: 'Cho phép cắm thêm Cần phụ trên bờ (phím N) có chuông báo cắn câu leng keng 🔔 trong khi tay cầm cần chính!',
  },
  {
    id: 'tool_sonar_pro', icon: '📡', name: 'Máy Dò Siêu Âm Sonar Pro', cost: 2200, tag: 'Radar Pro',
    description: 'Nâng cấp Máy dò cá (Z): quét nhanh hơn, phân màu cá Ít gặp/Hiếm và phát hiện liên tục sóng Thủy Quái!',
  },
];

// ---------------------------------------------------------------------------
// GROUNDBAIT NESTS – "Ổ nhử" (4). Thrown at the aim point before casting.
// radius is in water-width units, duration in seconds.
// ---------------------------------------------------------------------------
export const NEST_ITEMS = [
  { id: 'nest_grain', icon: '🌾', name: 'Ổ Cám Gạo', cost: 120, packSize: 5, tag: 'Gói 5', description: 'Ổ cám rẻ tiền, thu hút cá ăn thực vật và cá ăn tạp.', radius: 0.13, duration: 70, biteBoost: 1.35, rarityBonus: 0.05, dietAffinity: aff(0.4, 0.8, 1.3, 1.6, 1.2), color: '#e6d49a' },
  { id: 'nest_fishmeal', icon: '🥣', name: 'Ổ Bột Cá Tanh', cost: 240, packSize: 5, tag: 'Gói 5', description: 'Mùi tanh nồng kéo cá săn mồi và cá tầng đáy tới.', radius: 0.15, duration: 70, biteBoost: 1.4, rarityBonus: 0.15, dietAffinity: aff(1.8, 1.6, 1.1, 0.3, 0.7), color: '#c9a07a' },
  { id: 'nest_shrimp', icon: '🦐', name: 'Ổ Tôm Xay', cost: 450, packSize: 4, tag: 'Gói 4', description: 'Ổ cỡ rộng, hấp dẫn gần như mọi loài (trừ cá ăn cỏ).', radius: 0.17, duration: 90, biteBoost: 1.6, rarityBonus: 0.25, dietAffinity: aff(1.4, 1.4, 1.5, 0.5, 1.5), color: '#f0a38a' },
  { id: 'nest_premium', icon: '🧪', name: 'Ổ Thính Sinh Học Cao Cấp', cost: 1100, packSize: 3, tag: 'Gói 3', description: 'Công thức bí truyền: ổ lớn, giữ lâu, kéo cả cá hiếm đến.', radius: 0.2, duration: 120, biteBoost: 1.9, rarityBonus: 0.45, dietAffinity: aff(1.5, 1.5, 1.5, 1.5, 1.5), color: '#9be8d0' },
  { id: 'nest_homemade_mix', icon: '🍲', craftOnly: true, name: 'Ổ Thính Tổng Hợp Tự Pha', cost: 680, packSize: 3, tag: 'Pha chế · Bếp', description: 'Trộn Cơm Hộp + Bánh Mì + cá nhỏ tại Bếp (O). Quầng thính lớn giữ lâu 110s, hút mạnh mọi đàn cá!', radius: 0.19, duration: 110, biteBoost: 1.82, rarityBonus: 0.36, dietAffinity: aff(1.5, 1.7, 1.7, 1.7, 1.4), color: '#f5d08a' },
  { id: 'nest_farm_ferment', icon: '🍯', craftOnly: true, name: 'Ổ Thính Lên Men Nông Trại (VAC)', cost: 980, packSize: 4, tag: 'Nông trại · Hút Boss', description: 'Ủ Ngô Vàng + Lúa Mạch + Mật Ong tại Nông Trại 3D (B). Quầng khổng lồ giữ 130s, kéo cá khủng & Boss!', radius: 0.22, duration: 130, biteBoost: 1.98, rarityBonus: 0.52, dietAffinity: aff(1.6, 1.8, 1.9, 1.9, 1.6), color: '#fbbf24' },
];

// ---------------------------------------------------------------------------
// FOOD & DRINKS – refill angler hunger / thirst / energy (0..100)
// ---------------------------------------------------------------------------
export const FOOD_ITEMS = [
  { id: 'food_bread', icon: '🍞', kind: 'food', name: 'Bánh Mì Thịt', cost: 12, hunger: 28, thirst: 0, energy: 4, tag: 'Ăn', description: 'Bữa lót dạ nhanh gọn.' },
  { id: 'food_noodle', icon: '🍜', kind: 'food', name: 'Mì Ly Nóng', cost: 20, hunger: 40, thirst: 6, energy: 8, tag: 'Ăn', description: 'Ấm bụng, no khá lâu.' },
  { id: 'food_rice', icon: '🍱', kind: 'food', name: 'Cơm Hộp Đầy Đủ', cost: 32, hunger: 62, thirst: 0, energy: 14, tag: 'Ăn', description: 'Bữa chính no nê, lấy lại sức bền.' },
  { id: 'food_fruit', icon: '🍎', kind: 'food', name: 'Trái Cây Tươi', cost: 14, hunger: 18, thirst: 14, energy: 6, tag: 'Ăn', description: 'Vừa đỡ đói vừa đỡ khát.' },
  { id: 'food_bar', icon: '🍫', kind: 'food', name: 'Thanh Năng Lượng', cost: 18, hunger: 15, thirst: 0, energy: 35, tag: 'Ăn', description: 'Bù thể lực nhanh.' },
  { id: 'drink_water', icon: '💧', kind: 'drink', name: 'Nước Lọc', cost: 6, hunger: 0, thirst: 35, energy: 0, tag: 'Uống', description: 'Giải khát cơ bản, rẻ nhất.' },
  { id: 'drink_coconut', icon: '🥥', kind: 'drink', name: 'Nước Dừa Tươi', cost: 14, hunger: 4, thirst: 50, energy: 5, tag: 'Uống', description: 'Mát lạnh, giải khát tuyệt vời.' },
  { id: 'drink_soda', icon: '🥤', kind: 'drink', name: 'Nước Ngọt Có Ga', cost: 12, hunger: 3, thirst: 32, energy: 8, tag: 'Uống', description: 'Sảng khoái tức thì.' },
  { id: 'drink_coffee', icon: '☕', kind: 'drink', name: 'Cà Phê Sữa Đá', cost: 22, hunger: 0, thirst: 15, energy: 45, tag: 'Uống', description: 'Tỉnh táo, lấy lại thể lực.' },
  { id: 'drink_energy', icon: '⚡', kind: 'drink', name: 'Nước Tăng Lực', cost: 35, hunger: 0, thirst: 30, energy: 70, tag: 'Uống', description: 'Hồi phục thể lực cực mạnh.' },
];

// ---------------------------------------------------------------------------
// Catalog helpers
// ---------------------------------------------------------------------------
export const SHOP_TABS = [
  { id: 'rod', label: 'Cần câu', icon: '🎣', mode: 'equip', items: ROD_ITEMS },
  { id: 'reel', label: 'Máy câu', icon: '⚙️', mode: 'equip', items: REEL_ITEMS },
  { id: 'line', label: 'Dây câu', icon: '🧵', mode: 'equip', items: LINE_ITEMS },
  { id: 'float', label: 'Phao', icon: '💡', mode: 'equip', items: FLOAT_ITEMS },
  { id: 'net', label: 'Vợt', icon: '🥅', mode: 'equip', items: NET_ITEMS },
  { id: 'tool', label: 'Đồ nghề', icon: '🔔', mode: 'tool', items: TOOL_ITEMS },
  { id: 'bait', label: 'Mồi câu', icon: '🪱', mode: 'bait', items: BAIT_ITEMS },
  { id: 'nest', label: 'Ổ nhử', icon: '🌾', mode: 'nest', items: NEST_ITEMS },
  { id: 'food', label: 'Ăn uống', icon: '🍱', mode: 'food', items: FOOD_ITEMS },
];

export const VAC_MEAL_ITEMS = [
  { id: 'food_farm_omelette', icon: '🍳', kind: 'food', craftOnly: true, name: 'Trứng Ốp La Cá Nướng (VAC)', cost: 160, hunger: 55, thirst: 15, energy: 35, tag: 'Bếp VAC', description: 'Chế biến tại Nông Trại 3D: hồi No, Khát & Thể lực cực tốt.' },
  { id: 'food_farm_butterfish', icon: '🧈', kind: 'food', craftOnly: true, name: 'Cá Áp Chảo Bơ Tỏi (VAC)', cost: 340, hunger: 75, thirst: 10, energy: 55, tag: 'Bếp VAC', description: 'Món VIP từ Bơ Mật Ong + cá tươi: hồi mạnh Thể lực kéo cá khủng!' },
  { id: 'food_farm_trufflesoup', icon: '🍲', kind: 'food', craftOnly: true, name: 'Súp Kem Nấm Truffle (VAC)', cost: 520, hunger: 65, thirst: 45, energy: 85, tag: 'Bếp VAC', description: 'Sữa Dê + Nấm Truffle Đen thượng hạng: phục hồi 85 Thể lực tức thì!' },
  { id: 'food_farm_hotpot', icon: '🥘', kind: 'food', craftOnly: true, name: 'Lẩu Nông Trại Hoàng Gia (VAC)', cost: 680, hunger: 95, thirst: 55, energy: 100, tag: 'Bếp VAC · VIP', description: 'Phô Mai + Rau củ + Cá tươi: đầy 100% Thể lực để chiến Boss Đại Dương!' },
];

export const ITEMS_BY_ID = Object.fromEntries([
  ...SHOP_TABS.flatMap((t) => t.items.map((i) => [i.id, i])),
  ...VAC_MEAL_ITEMS.map((m) => [m.id, m]),
]);

export const DEFAULT_EQUIP = Object.freeze({
  rod: 'rod_bamboo',
  reel: 'reel_basic',
  line: 'line_nylon',
  float: 'float_basic',
  net: 'net_none',
  bait: 'bait_bread',
  nest: 'nest_grain',
});

export function isOwned(save, catId, item) {
  return item.cost === 0 || (save.owned?.[catId] || []).includes(item.id);
}

/** Returns a copy of the item with the zone-specific multipliers applied (or the item itself). */
export function applyZoneBonus(item, zoneId) {
  const bonus = item?.zoneBonus?.[zoneId];
  if (!bonus) return item;
  const out = { ...item, bonusActive: true };
  for (const [key, mult] of Object.entries(bonus)) {
    if (typeof out[key] === 'number') out[key] *= mult;
  }
  if (out.castRange > 1) out.castRange = 1;
  return out;
}

export function getPlayerGearStats(save, zoneId = save.currentZone) {
  const eq = save.equip || DEFAULT_EQUIP;
  const pick = (id, fallback) => ITEMS_BY_ID[id] || fallback;
  return {
    rod: applyZoneBonus(pick(eq.rod, ROD_ITEMS[0]), zoneId),
    reel: applyZoneBonus(pick(eq.reel, REEL_ITEMS[0]), zoneId),
    line: applyZoneBonus(pick(eq.line, LINE_ITEMS[0]), zoneId),
    float: applyZoneBonus(pick(eq.float, FLOAT_ITEMS[0]), zoneId),
    net: pick(eq.net, NET_ITEMS[0]),
    bait: pick(eq.bait, BAIT_ITEMS[0]),
    nest: pick(eq.nest, NEST_ITEMS[0]),
    hasRodStand: (save.owned?.tool || []).includes('tool_rod_stand'),
    hasSonarPro: (save.owned?.tool || []).includes('tool_sonar_pro'),
  };
}
