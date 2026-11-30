// 天气 / 时段：以 HDRI 为环境光和背景，配对的灯光、雾、调色参数
// 每套天气是一份完整「摄影设定」：光比、色温、雾浓度、地面干湿

export const WEATHERS = {
  day: {
    id: 'day', name: '白天', desc: '晴空万里',
    hdr: 'day',
    skyRot: 0.6,
    skyIntensity: 0.62,
    bgIntensity: 1.0,
    light: {
      // 卡通要的是「光比大」，不是「整体亮」。
      // 提高直射的同时必须压低天光与曝光，否则整屏冲白。
      // 实测：太阳 1.5 / 天光 0.5 / 曝光 0.92 是明暗分明又不炸的点。
      hemiSky: 0xcfe8ff, hemiGround: 0x8fa060, hemiInt: 0.50,
      sunColor: 0xfff4d8, sunInt: 1.55,
      fillColor: 0xa8ccf0, fillInt: 0.16,
    },
    // z 必须为正：太阳在相机这一侧（身后偏上），
    // 相机看到的那一面才是受光面。z 取负会让骑手变成剪影。
    // 阴影因此落在骑手前方（画面上方），正好补出纵深。
    sunDir: [-0.58, 0.70, 0.44],
    // 雾要极轻：雾会吃掉饱和度，是「远处发灰」的元凶。
    // 只在极远处留一层空气感，颜色取天空的低空色。
    fog: { color: 0xc4dcee, near: 900, far: 2400 },
    exposure: 0.92,
    grade: { saturation: 1.20, contrast: 1.06, vignette: 0.16 },
    roadWet: 0.06,
    lampOn: false,
    stars: 0, moon: 0,
    rain: 0, snow: 0,
    ambientBoost: 0,
  },

  night: {
    id: 'night', name: '黑夜', desc: '星空与路灯',
    hdr: 'night',
    skyRot: 2.1,
    skyIntensity: 0.85,
    bgIntensity: 1.0,
    light: {
      // 动画夜色：月光要能分出「受光面 / 背光面」，
      // 天光负责把暗部提到蓝紫而不是黑。
      // 天光给足：卡通夜景的草地是「深蓝绿」，不是纯黑。
      // 只有写实夜景才允许暗部死黑，动画里那会让画面塌掉。
      hemiSky: 0x6c8ad4, hemiGround: 0x40586e, hemiInt: 1.25,
      sunColor: 0xc8dcff, sunInt: 1.15,
      fillColor: 0x8aa4dc, fillInt: 0.40,
    },
    sunDir: [0.50, 0.68, 0.52],
    fog: { color: 0x2a3f60, near: 700, far: 2100 },
    exposure: 1.16,
    grade: { saturation: 1.10, contrast: 1.06, vignette: 0.20 },
    roadWet: 0.30,
    lampOn: true,
    stars: 0.9, moon: 1,
    rain: 0, snow: 0,
    ambientBoost: 0.06,
  },

  rain: {
    id: 'rain', name: '下雨', desc: '湿滑路面',
    hdr: 'rain',
    skyRot: 1.2,
    skyIntensity: 0.62,
    bgIntensity: 0.82,
    light: {
      // 卡通渲染对弱光很敏感：阴天也要保证足够的环境填充，
      // 否则阶梯光照会把树压成纯黑剪影
      // 雨天也要有足够的天光：阴天只是「没有强直射」，
      // 不是「没有光」。天光压太低会让草地和路面塌成黑色，
      // 而远处又因为雾变白，形成「近黑远白」的断层。
      hemiSky: 0xbcd4e8, hemiGround: 0x6a7a72, hemiInt: 1.15,
      sunColor: 0xdae6f2, sunInt: 0.90,
      fillColor: 0xbcd4e8, fillInt: 0.30,
    },
    sunDir: [-0.42, 0.80, 0.44],
    // 雨天的雾要「远而淡」：太近会在远处形成一条生硬的白墙，
    // 把地平线切成两段。雨幕感靠雨丝本身表达，不靠浓雾。
    fog: { color: 0xa8bccc, near: 700, far: 2200 },
    exposure: 1.06,
    grade: { saturation: 0.92, contrast: 1.04, vignette: 0.20 },
    roadWet: 0.92,          // 近满湿：镜面反射雨天路面
    lampOn: true,
    stars: 0, moon: 0,
    rain: 1, snow: 0,
    ambientBoost: 0.04,
  },

  snow: {
    id: 'snow', name: '下雪', desc: '雪覆大地',
    hdr: 'snow',
    skyRot: 0.3,
    skyIntensity: 0.42,
    bgIntensity: 0.72,
    light: {
      // 雪天要「亮」：雪本身是高反照率材质，画面偏暗就不像雪。
      // 天光给足 + 曝光抬起来，让雪地接近白而不是灰蓝。
      hemiSky: 0xd8e8f8, hemiGround: 0xb0c0cc, hemiInt: 1.05,
      sunColor: 0xf4f8ff, sunInt: 1.00,
      fillColor: 0xc8d8e8, fillInt: 0.28,
    },
    sunDir: [-0.48, 0.76, 0.46],
    // 雪天雾要「远而柔」：太近会形成一条白墙把地平线切断。
    fog: { color: 0xd0e0ec, near: 600, far: 2000 },
    exposure: 1.02,
    grade: { saturation: 0.96, contrast: 1.03, vignette: 0.18 },
    roadWet: 0.30,
    lampOn: true,
    stars: 0, moon: 0,
    rain: 0, snow: 1,
    ambientBoost: 0.10,
  },
};

export const WEATHER_ORDER = ['day', 'night', 'rain', 'snow'];
export const DEFAULT_WEATHER = 'day';

/* 配色方案：两种座驾各 4 色（含车库解锁涂装） */
export const PALETTES = {
  bike: [
    { id: 'teal', name: '青碧', swatch: '#1fb3ab', price: 0,
      frame: [0.055, 0.615, 0.596], frameDark: [0.030, 0.430, 0.420],
      accent: [1.000, 0.708, 0.278], rim: [0.760, 0.790, 0.830],
      metal: [0.620, 0.650, 0.700], seat: [0.075, 0.088, 0.115] },
    { id: 'coral', name: '珊瑚', swatch: '#f2705a', price: 120,
      frame: [0.850, 0.230, 0.180], frameDark: [0.620, 0.140, 0.110],
      accent: [0.145, 0.620, 0.780], rim: [0.900, 0.910, 0.920],
      metal: [0.700, 0.720, 0.750], seat: [0.085, 0.075, 0.085] },
    { id: 'sakura', name: '樱粉', swatch: '#ff8fb1', price: 220,
      frame: [0.940, 0.460, 0.620], frameDark: [0.720, 0.280, 0.440],
      accent: [1.000, 0.880, 0.520], rim: [0.960, 0.920, 0.940],
      metal: [0.780, 0.750, 0.780], seat: [0.220, 0.140, 0.180] },
    { id: 'gold', name: '鎏金', swatch: '#f5b82e', price: 400,
      frame: [0.920, 0.660, 0.120], frameDark: [0.680, 0.440, 0.060],
      accent: [0.160, 0.220, 0.340], rim: [0.980, 0.860, 0.460],
      metal: [0.840, 0.760, 0.520], seat: [0.110, 0.095, 0.085] },
  ],
  scooter: [
    { id: 'midnight', name: '墨夜', swatch: '#2b3550', price: 0,
      frame: [0.105, 0.155, 0.255], frameDark: [0.070, 0.105, 0.180],
      accent: [1.000, 0.470, 0.230], rim: [0.760, 0.790, 0.830],
      metal: [0.640, 0.670, 0.720], seat: [0.130, 0.150, 0.190] },
    { id: 'mint', name: '薄荷', swatch: '#3cc9a0', price: 120,
      frame: [0.110, 0.700, 0.520], frameDark: [0.060, 0.480, 0.360],
      accent: [0.115, 0.140, 0.200], rim: [0.800, 0.830, 0.850],
      metal: [0.700, 0.730, 0.760], seat: [0.110, 0.130, 0.150] },
    { id: 'sakura', name: '樱粉', swatch: '#ff8fb1', price: 220,
      frame: [0.940, 0.460, 0.620], frameDark: [0.720, 0.280, 0.440],
      accent: [1.000, 0.880, 0.520], rim: [0.960, 0.920, 0.940],
      metal: [0.780, 0.750, 0.780], seat: [0.220, 0.140, 0.180] },
    { id: 'gold', name: '鎏金', swatch: '#f5b82e', price: 400,
      frame: [0.920, 0.660, 0.120], frameDark: [0.680, 0.440, 0.060],
      accent: [0.160, 0.220, 0.340], rim: [0.980, 0.860, 0.460],
      metal: [0.840, 0.760, 0.520], seat: [0.110, 0.095, 0.085] },
  ],
};

/* 材质名映射：模型里写的名字 → 运行时按配色换色 */
export const BIKE_MATERIAL_MAP = {
  BikeFrame: 'frame',
  BikeFrameDark: 'frameDark',
  BikeAccent: 'accent',
  BikeRim: 'rim',
  BikeMetal: 'metal',
  BikeSeat: 'seat',
};

export const SCOOTER_MATERIAL_MAP = {
  ScootFrame: 'frame',
  ScootFrameDark: 'frameDark',
  ScootAccent: 'accent',
  ScootRim: 'rim',
  ScootMetal: 'metal',
  ScootDeck: 'seat',
};

/* 鹈鹕上跟着配色走的两块 */
export const PELICAN_ACCENT_MATERIALS = ['PelicanCap', 'PelicanAccent'];
