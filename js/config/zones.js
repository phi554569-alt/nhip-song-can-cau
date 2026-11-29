/**
 * 8 fishing zones — all unlocked for exploration & testing.
 * Paid zones (hourlyFee > 0) require a time ticket billed per fishing hour
 * (1 fishing hour = 120 real seconds / 2 real minutes).
 *   biteMult    – how fast fish bite in this water (stocked ponds are faster)
 *   rarityBoost – multiplier on the chance of uncommon+ fish
 */

const pal = (shallow, mid, deep, bedTint, causticColor, fresnelTint) => ({ shallow, mid, deep, bedTint, causticColor, fresnelTint });
const sky = (dayTop, dayHorizon, dawnTop, dawnHorizon, duskTop, duskHorizon, nightTop, nightHorizon) => ({
  dayTop, dayHorizon, dawnTop, dawnHorizon, duskTop, duskHorizon, nightTop, nightHorizon,
});

export const ZONES = [
  {
    id: 'calm_lake',
    name: 'Hồ Tĩnh',
    englishName: 'Calm Lake',
    subtitle: 'Hồ thông xanh & lá sen phẳng lặng',
    description:
      'Làn nước ngọc bích trong vắt giữa thung lũng núi thông, điểm xuyết thảm lá sen hồng nổi trên mặt nước. Lý tưởng để thư giãn và làm quen kỹ thuật quăng cần.',
    unlockLevel: 1, unlockCost: 0, maxDepthMeters: 9,
    currentFlow: 0.0, waveChoppiness: 0.15,
    ambientType: 'lake', propStyle: 'lily_leaves', shoreStyle: 'wooden_dock', horizonStyle: 'pine_mountains',
    hourlyFee: 0, biteMult: 0.65, rarityBoost: 1.0,
    waterPalette: pal([58, 146, 134], [27, 94, 102], [13, 47, 62], [108, 128, 94], [188, 252, 232], [152, 218, 224]),
    skyAccent: sky('#2c78b8', '#a5daf0', '#3e3d73', '#f8a978', '#2a2459', '#e9775a', '#071124', '#173052'),
    difficultyLabel: 'Tự nhiên · Miễn phí',
  },
  {
    id: 'stocked_pond',
    name: 'Hồ Câu Dịch Vụ Sen Vàng',
    englishName: 'Golden Lotus Fishing Pond',
    subtitle: 'Chòi gỗ, đèn lồng & sen vàng thả cá',
    description:
      'Hồ câu giải trí có chòi thu vé và bảng giá ven bờ, thả sẵn nhiều cá trắm, rô phi, cá tra dầu và Koi quý. Cá cắn nhanh hơn và dễ gặp cá hiếm hơn.',
    unlockLevel: 1, unlockCost: 0, maxDepthMeters: 6,
    currentFlow: 0.0, waveChoppiness: 0.12,
    ambientType: 'pond', propStyle: 'lily_leaves', shoreStyle: 'wooden_dock', horizonStyle: 'pond_cabin',
    hourlyFee: 60, biteMult: 0.82, rarityBoost: 1.1,
    waterPalette: pal([70, 150, 120], [38, 104, 92], [20, 64, 66], [120, 120, 84], [200, 255, 220], [160, 225, 215]),
    skyAccent: sky('#3280bb', '#b4e0ee', '#46417a', '#fbb384', '#2f2862', '#ee7f5c', '#081326', '#1a3354'),
    difficultyLabel: 'Dịch vụ · 60 xu/giờ',
  },
  {
    id: 'river_bend',
    name: 'Khúc Sông',
    englishName: 'River Bend',
    subtitle: 'Cầu đá cổ, hàng liễu rủ & lá thu trôi',
    description:
      'Dòng sông mùa thu uốn quanh cây cầu đá dưới rặng liễu rủ. Dòng chảy nhẹ cuốn phao trôi ngang, ẩn giấu cá hồi vân, cá lăng và cá tầm đáy sông.',
    unlockLevel: 1, unlockCost: 0, maxDepthMeters: 16,
    currentFlow: 18.0, waveChoppiness: 0.35,
    ambientType: 'river', propStyle: 'autumn_leaves', shoreStyle: 'stone_bank', horizonStyle: 'willow_hills',
    hourlyFee: 0, biteMult: 0.6, rarityBoost: 1.0,
    waterPalette: pal([64, 140, 148], [30, 88, 110], [15, 42, 64], [122, 110, 88], [195, 244, 240], [165, 212, 232]),
    skyAccent: sky('#2a72b5', '#b6dff2', '#4c3f75', '#f9b17b', '#322354', '#ed7d55', '#091224', '#1c2f4f'),
    difficultyLabel: 'Tự nhiên · Miễn phí',
  },
  {
    id: 'mountain_stream',
    name: 'Suối Đầu Nguồn',
    englishName: 'Mountain Stream',
    subtitle: 'Núi tuyết, thác đổ trắng xóa & suối trong',
    description:
      'Dòng suối lạnh chảy xiết ngay dưới chân thác nước đổ từ vách núi tuyết. Nơi trú ngụ của cá hồi vàng, cá anh vũ và Thủy Long Suối Bạc.',
    unlockLevel: 1, unlockCost: 0, maxDepthMeters: 7,
    currentFlow: 30.0, waveChoppiness: 0.55,
    ambientType: 'stream', propStyle: 'autumn_leaves', shoreStyle: 'stone_bank', horizonStyle: 'snow_peaks',
    hourlyFee: 95, biteMult: 0.58, rarityBoost: 1.05,
    waterPalette: pal([90, 168, 170], [40, 112, 128], [18, 64, 88], [128, 126, 120], [210, 250, 255], [180, 225, 240]),
    skyAccent: sky('#2a78c0', '#c2e6f6', '#444078', '#f6b48a', '#2e2659', '#e98a67', '#071227', '#1a3355'),
    difficultyLabel: 'Trung bình · 95 xu/giờ',
  },
  {
    id: 'coastal_pier',
    name: 'Cầu Cảng Ven Biển',
    englishName: 'Coastal Pier',
    subtitle: 'Hải đăng đỏ trắng, thuyền buồm & hải âu',
    description:
      'Cầu cảng gỗ nhìn ra vịnh biển xanh thẳm với ngọn hải đăng quay đèn và cánh buồm xa khơi. Hội tụ cá hồng, cá nhồng bạc, cá mú khổng lồ và cá đuối ánh trăng.',
    unlockLevel: 1, unlockCost: 0, maxDepthMeters: 34,
    currentFlow: -10.0, waveChoppiness: 0.62,
    ambientType: 'coast', propStyle: 'sea_foam', shoreStyle: 'coastal_pier', horizonStyle: 'lighthouse_bay',
    hourlyFee: 160, biteMult: 0.55, rarityBoost: 1.0,
    waterPalette: pal([48, 138, 168], [19, 82, 128], [9, 36, 74], [132, 126, 102], [176, 236, 255], [160, 214, 248]),
    skyAccent: sky('#1b64b3', '#9fd8f7', '#363b7a', '#ff9d76', '#251e57', '#eb6c63', '#050d1e', '#13284b'),
    difficultyLabel: 'Khó · 160 xu/giờ',
  },
  {
    id: 'mangrove_swamp',
    name: 'Đầm Ngập Mặn',
    englishName: 'Mangrove Swamp',
    subtitle: 'Rừng đước rễ chằng chịt, nhà sàn & xuồng gỗ',
    description:
      'Vùng nước lợ xanh rêu len lỏi qua rễ đước rậm rạp, nhà sàn mái lá và xuồng gỗ neo bờ. Cẩn thận cá chẽm, cá khế khổng lồ và cả Cá Mập Bò!',
    unlockLevel: 1, unlockCost: 0, maxDepthMeters: 12,
    currentFlow: 6.0, waveChoppiness: 0.3,
    ambientType: 'swamp', propStyle: 'mangrove_debris', shoreStyle: 'wooden_dock', horizonStyle: 'mangrove_forest',
    hourlyFee: 260, biteMult: 0.56, rarityBoost: 1.1,
    waterPalette: pal([78, 120, 80], [46, 86, 70], [24, 50, 50], [92, 86, 60], [190, 235, 170], [150, 200, 170]),
    skyAccent: sky('#3b7e92', '#c4e4c6', '#4a4378', '#f3b48a', '#352a58', '#e48160', '#08121f', '#18302e'),
    difficultyLabel: 'Khó · 260 xu/giờ',
  },
  {
    id: 'deep_ocean',
    name: 'Đại Dương Sâu',
    englishName: 'Deep Ocean',
    subtitle: 'Boong tàu khơi xa, sóng lớn & vực thẳm',
    description:
      'Thả câu từ đuôi tàu câu ngoài khơi xa giữa làn nước xanh chàm thăm thẳm. Đối đầu cá ngừ vây vàng, cá kiếm, cá cờ xanh và Cá Vây Tay Cổ Đại.',
    unlockLevel: 1, unlockCost: 0, maxDepthMeters: 120,
    currentFlow: 14.0, waveChoppiness: 0.9,
    ambientType: 'ocean', propStyle: 'abyss_foam', shoreStyle: 'boat_stern', horizonStyle: 'open_ocean',
    hourlyFee: 550, biteMult: 0.48, rarityBoost: 1.0,
    waterPalette: pal([24, 92, 136], [12, 48, 92], [5, 18, 44], [34, 52, 78], [126, 218, 255], [118, 184, 240]),
    skyAccent: sky('#124c94', '#7bc0eb', '#262b63', '#f28b6b', '#1a1545', '#d65a62', '#030816', '#0d1e3d'),
    difficultyLabel: 'Thử thách · 550 xu/giờ',
  },
  {
    id: 'frozen_lake',
    name: 'Hồ Băng Phương Bắc',
    englishName: 'Frozen Northern Lake',
    subtitle: 'Cực quang, tuyết rơi & băng trôi bắc cực',
    description:
      'Hồ băng lạnh giá dưới bầu trời cực quang xanh tím và những tảng băng trôi lấp lánh. Nơi ẩn náu của cá hồi bắc cực, cá tầm và Cá Mập Greenland Cổ Đại.',
    unlockLevel: 1, unlockCost: 0, maxDepthMeters: 40,
    currentFlow: 0.0, waveChoppiness: 0.08,
    ambientType: 'ice', propStyle: 'ice_floes', shoreStyle: 'ice_shelf', horizonStyle: 'snow_forest',
    hourlyFee: 800, biteMult: 0.45, rarityBoost: 1.2,
    waterPalette: pal([120, 190, 205], [60, 130, 168], [24, 70, 116], [140, 160, 175], [215, 245, 255], [190, 225, 250]),
    skyAccent: sky('#4c8fc8', '#d6eefc', '#3a3a78', '#e8b0b8', '#2a2656', '#c98aa8', '#050c1e', '#12294a'),
    difficultyLabel: 'Cực khó · 800 xu/giờ',
  },
];

export const ZONES_BY_ID = Object.fromEntries(ZONES.map((z) => [z.id, z]));
export const ALL_ZONE_IDS = ZONES.map((z) => z.id);
