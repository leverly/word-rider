"""
环境资产：树 / 岩石 / 草丛 / 花 / 路灯 / 护栏 / 里程牌，导出为独立 glb。

造型方针：3D 动画（Pixar / Disney / Animal Crossing）那一套，
不是写实植被。要点：

  1. 体块要厚。写实的「一片片薄叶子」在低多边形卡通里只会变成噪点，
     所以树冠是一个整体融合的软体块，靠轮廓的起伏说话。
  2. 形状要可读。远处一眼能分出「针叶 / 阔叶 / 灌木」三种剪影。
  3. 面要少。几百面的圆润块体比几万面的薄叶更「动画」，
     而且描边/阶梯光照在低模上才干净。

产出（models/）：
  tree_pine.glb     针叶（层叠裙边，高 7.2m）
  tree_broad.glb    阔叶（云朵状冠，高 5.6m）
  tree_small.glb    灌木（三团融合，高 1.4m）
  grass_tuft.glb    草丛（0.4m，贴地）
  flower.glb        小花（0.25m）
  rock_a.glb        岩石（0.9m）
  rock_b.glb        岩块（1.6m）
  lamp.glb          路灯（6.2m，灯头可换材质）
  guardrail.glb     公路护栏（4m 段，可拼接）
  bollard.glb       轮廓柱
  signpost.glb      绿色里程牌
  windmill.glb      风车（远景剪影）
  mountain.glb      远山（带雪线）
"""
import bpy
import bmesh
import math
import random
import sys
import os
from mathutils import Vector, Euler, Matrix

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib_mesh import *   # noqa

OUT_DIR = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else 'app/models'
random.seed(1234)


def tube(a, b, rx, rz=None, sections=12, name='tube', mat=None, cap=True):
    """两点之间的椭圆截面直管（正交架，方向无关）"""
    A, B = Vector(a), Vector(b)
    d = B - A
    if d.length < 1e-6:
        return None
    dz = d.normalized()
    ref = Vector((0, 0, 1)) if abs(dz.z) < 0.94 else Vector((0, 1, 0))
    sx = dz.cross(ref).normalized()
    sz = sx.cross(dz).normalized()
    if rz is None:
        rz = rx
    rings = []
    for i in range(7):
        t = i / 6
        c = A + d * t
        ring = []
        for j in range(sections):
            a = 2 * math.pi * j / sections
            ring.append(c + sx * (math.cos(a) * rx) + sz * (math.sin(a) * rz))
        rings.append(ring)
    ob = loft(name, rings, close_caps=cap)
    if mat:
        assign(ob, mat)
    return ob


def bark_mat():
    return pbr('Bark', (0.230, 0.168, 0.118, 1), roughness=0.86)


def trunk(name, base, height, r0, r1, bend=0.0, bark=None, segs=14, sides=12):
    """树干：底部略粗，向上收窄并带弯曲"""
    rings = []
    N = 12
    for i in range(N + 1):
        t = i / N
        z = base.z + height * t
        r = r0 + (r1 - r0) * (t ** 0.65)
        # 弯曲
        ox = math.sin(t * math.pi * 0.9) * bend
        oy = math.cos(t * math.pi * 0.7) * bend * 0.6
        ring = []
        for k in range(sides):
            a = 2 * math.pi * k / sides
            # 树皮不规则：半径带一点噪声
            rr = r * (1 + 0.09 * math.sin(a * 5 + t * 9))
            ring.append(Vector((base.x + ox + math.cos(a) * rr,
                                base.y + oy + math.sin(a) * rr,
                                z)))
        rings.append(ring)
    ob = loft(name, rings, close_caps=True)
    shade_smooth(ob, 50)
    assign(ob, bark)
    return ob


def leaf_cluster(name, center, radius, mats, count=1, squash=0.80, seed=0,
                 leaf_count=None):
    """
    树冠团块：metaball 融合成一整块软体，再用低频 displacement 打起伏。

    旧做法是「融合核心 + 几十片薄叶」。问题在卡通渲染下会放大：
    薄叶在阶梯光照里几乎只有一面受光，全变成深色碎片，
    远看像树上落了虫子。3D 动画的树冠是一整块有体积的云朵，
    轮廓靠团块本身的起伏来破，不靠叶子。

    leaf_count 保留在签名里只是为了不破坏调用点，现在不再生成叶片。
    """
    rnd = random.Random(seed)

    elems = []
    for i in range(max(1, count)):
        off = Vector((rnd.uniform(-0.42, 0.42) * radius,
                      rnd.uniform(-0.42, 0.42) * radius,
                      rnd.uniform(-0.26, 0.26) * radius))
        elems.append((center + off, radius * rnd.uniform(0.62, 0.86),
                      (1.0, 1.0, squash)))
    # resolution 直接决定三角面数。0.10 时一颗针叶树约 1.7 万面，
    # 场景里有近 400 棵 = 670 万面，是最大的性能负担。
    # 0.17 仍能保持轮廓圆润（团块本身已经很大），面数降到约 1/3。
    blob = metaball_blob(f'{name}Blob', elems,
                         resolution=radius * 0.17, smooth_iter=1)

    # 起伏：低频做大的鼓包（云的轮廓），高频只做很轻的表面不平整。
    # 强度不能大，否则团块会碎成花椰菜。
    add_displace(blob, noise_texture(f'{name}N1', 3.2 / max(radius, 0.1), 3, 0.5),
                 radius * 0.20)
    add_displace(blob, noise_texture(f'{name}N2', 11.0 / max(radius, 0.1), 2, 0.4),
                 radius * 0.055)
    apply_modifiers(blob)
    # 平滑角拉高：卡通树冠要圆润，硬棱会显廉价
    shade_smooth(blob, 62)
    assign(blob, mats[0])
    blob.name = name
    return blob


def make_leaf(name, length, width):
    """一片叶子：椭圆叶身 + 中脉隆起 + 轻微卷曲（叶片模型内部使用）"""
    rings = []
    N = 6
    for i in range(N + 1):
        t = i / N
        y = length * t
        e = math.sin(math.pi * min(1.0, t ** 0.62)) ** 0.60
        w = max(width * e * 0.5, width * 0.06)
        th = 0.0030 * (0.45 + 0.55 * math.sin(math.pi * t))
        curl = -0.20 * length * (t ** 2)
        ring = []
        for k in range(8):
            a = 2 * math.pi * k / 8
            cu, cv = math.cos(a), math.sin(a)
            ring.append(Vector((cu * w, y,
                                curl + cv * th
                                + 0.0020 * (1 - abs(cu)) * math.sin(math.pi * t))))
        rings.append(ring)
    ob = loft(name, rings, close_caps=True)
    shade_smooth(ob, 60)
    return ob


def orient_leaf(ob, root, direction, spin=0.0):
    """叶片局部 +Y 指向 direction"""
    y = Vector(direction).normalized()
    ref = Vector((0, 0, 1))
    if abs(y.dot(ref)) > 0.97:
        ref = Vector((1, 0, 0))
    x = y.cross(ref).normalized()
    z = x.cross(y).normalized()
    R = Matrix((
        (x.x, y.x, z.x, 0.0),
        (x.y, y.y, z.y, 0.0),
        (x.z, y.z, z.z, 0.0),
        (0.0, 0.0, 0.0, 1.0),
    ))
    ob.matrix_world = (Matrix.Translation(Vector(root))
                       @ R @ Matrix.Rotation(spin, 4, 'Y'))
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    return ob


# ══════════════════════════════════════════════════════════════
#  配色：卡通不是「深绿」，而是明度高、饱和度高的绿。
#  写实树是 (0.05,0.18,0.08)，在 sRGB 里接近黑；
#  动画里的树是 (0.16,0.55,0.22) 这种一眼看得出是绿的颜色。
# ══════════════════════════════════════════════════════════════
PINE_GREENS = [(0.145, 0.470, 0.255), (0.190, 0.560, 0.300), (0.110, 0.390, 0.215)]
BROAD_GREENS = [(0.235, 0.620, 0.245), (0.310, 0.700, 0.280), (0.175, 0.510, 0.205)]
BUSH_GREENS = [(0.260, 0.640, 0.255), (0.190, 0.520, 0.215)]
BARK_COLOR = (0.360, 0.240, 0.150)


def build_pine():
    """针叶树：细直主干 + 四层「裙边」冠。

    裙边是卡通针叶树的标志：每层是一圈扁平的融合团块，
    层与层之间留出缝隙能看到树干，剪影立刻和阔叶树分开。
    """
    reset_scene()
    bark = pbr('Bark', (*BARK_COLOR, 1), roughness=0.86)
    leaves = [pbr(f'PineLeaf{i}', (*c, 1), roughness=0.80, sheen=0.2)
              for i, c in enumerate(PINE_GREENS)]

    H = 7.2
    parts = [trunk('pineTrunk', Vector((0, 0, 0)), H * 0.80, 0.20, 0.075,
                   bend=0.03, bark=bark)]

    # 四层裙边：半径自下而上递减，层高间距固定
    layers = [
        (H * 0.26, 2.05, 5, 0),
        (H * 0.45, 1.80, 5, 1),
        (H * 0.62, 1.42, 4, 2),
        (H * 0.77, 1.00, 3, 1),
    ]
    for li, (z, r, n, mi) in enumerate(layers):
        rnd = random.Random(100 + li)
        # 中心一团兜住中间的空洞
        parts.append(leaf_cluster(f'pineCore{li}', Vector((0, 0, z)),
                                  r * 0.62, [leaves[mi]],
                                  count=2, squash=0.62,
                                  seed=200 + li * 10))
        for i in range(n):
            ang = 2 * math.pi * i / n + rnd.uniform(-0.22, 0.22)
            dist = r * rnd.uniform(0.62, 0.78)
            c = Vector((math.cos(ang) * dist, math.sin(ang) * dist,
                        z + rnd.uniform(-0.10, 0.10)))
            parts.append(leaf_cluster(
                f'pineLeaf{li}_{i}', c, r * rnd.uniform(0.46, 0.58),
                [leaves[(mi + i) % 3]], count=1, squash=0.58,
                seed=210 + li * 10 + i))

    # 树尖：一个立着的小团，收住轮廓
    parts.append(leaf_cluster('pineTip', Vector((0, 0, H * 0.92)),
                              0.52, [leaves[1]], count=1, squash=0.90, seed=260))

    root = join_objects(parts, 'tree_pine')
    print(f'  pine tris: {tri_count():,}')
    export_glb(os.path.join(OUT_DIR, 'tree_pine.glb'), [root])


def build_broad():
    """阔叶树：短粗主干 + 分叉 + 一大团云朵状树冠。

    3D 动画的阔叶树 = 一个偏扁的球体感树冠，
    外轮廓由 5~7 个大小不一的团块叠出来，不是均匀球。
    """
    reset_scene()
    bark = pbr('Bark', (*BARK_COLOR, 1), roughness=0.86)
    leaves = [pbr(f'BroadLeaf{i}', (*c, 1), roughness=0.78, sheen=0.22)
              for i, c in enumerate(BROAD_GREENS)]

    H = 5.6
    parts = [trunk('broadTrunk', Vector((0, 0, 0)), H * 0.52, 0.26, 0.13,
                   bend=0.04, bark=bark)]

    # 两根粗短主枝，撑住树冠
    rnd = random.Random(77)
    for i in range(2):
        ang = math.radians(90 + i * 180 + rnd.uniform(-20, 20))
        base = Vector((0, 0, H * 0.34))
        end = base + Vector((math.cos(ang) * 0.85, math.sin(ang) * 0.85, H * 0.26))
        br = tube(base, end, 0.115, 0.105, sections=10,
                  name=f'branch{i}', mat=bark)
        if br:
            parts.append(br)

    # 树冠：7 个团块，中间大、四周小，整体压扁
    CY = H * 0.66
    crown = [
        (0.00, 0.00, 0.00, 1.55, 1),
        (1.05, 0.35, 0.10, 1.10, 0),
        (-0.95, -0.30, 0.05, 1.15, 2),
        (0.30, -1.00, -0.05, 1.00, 1),
        (-0.25, 0.98, 0.08, 1.05, 0),
        (0.55, 0.45, 0.62, 0.92, 2),
        (-0.50, -0.15, 0.70, 0.88, 1),
    ]
    for i, (dx, dy, dz, r, mi) in enumerate(crown):
        parts.append(leaf_cluster(
            f'crown{i}', Vector((dx, dy, CY + dz)), r,
            [leaves[mi]], count=2, squash=0.78, seed=300 + i * 7))

    root = join_objects(parts, 'tree_broad')
    print(f'  broad tris: {tri_count():,}')
    export_glb(os.path.join(OUT_DIR, 'tree_broad.glb'), [root])


def build_bush():
    """灌木：三团融合的低矮块，压在草上"""
    reset_scene()
    leaves = [pbr(f'BushLeaf{i}', (*c, 1), roughness=0.80, sheen=0.24)
              for i, c in enumerate(BUSH_GREENS)]
    parts = []
    for i, (c, r, mi) in enumerate([
        ((0.00, 0.00, 0.50), 0.56, 0),
        ((0.50, 0.22, 0.40), 0.42, 1),
        ((-0.44, -0.18, 0.38), 0.40, 0),
    ]):
        parts.append(leaf_cluster(f'bush{i}', Vector(c), r,
                                  [leaves[mi]], count=2, squash=0.72,
                                  seed=400 + i))
    root = join_objects(parts, 'tree_small')
    print(f'  bush tris: {tri_count():,}')
    export_glb(os.path.join(OUT_DIR, 'tree_small.glb'), [root])


def build_grass():
    """草丛：几片厚实的弯叶片。

    注意这是「厚叶」不是「薄面片」——薄面片在卡通光照里
    会整片变成暗色，而厚叶有正反两侧的明暗差，才有体积。
    """
    reset_scene()
    mat = pbr('GrassBlade', (0.300, 0.640, 0.230, 1), roughness=0.82, sheen=0.3)
    parts = []
    rnd = random.Random(900)
    for i in range(7):
        ang = 2 * math.pi * i / 7 + rnd.uniform(-0.35, 0.35)
        h = 0.30 + rnd.uniform(0, 0.22)
        lean = 0.12 + rnd.uniform(0, 0.10)
        # 一片叶：沿弧线放样，截面是扁椭圆（厚 2cm）
        rings = []
        N = 6
        for j in range(N + 1):
            t = j / N
            z = h * t
            # 向一侧弯
            ox = math.cos(ang) * lean * (t ** 1.7)
            oy = math.sin(ang) * lean * (t ** 1.7)
            w = 0.045 * (1 - t * 0.80)
            th = 0.018 * (1 - t * 0.60)
            ring = []
            for k in range(6):
                a = 2 * math.pi * k / 6
                # 截面沿「垂直于弯曲方向」展开
                px = -math.sin(ang) * math.cos(a) * w
                py = math.cos(ang) * math.cos(a) * w
                pz = math.sin(a) * th
                ring.append(Vector((ox + px, oy + py, z + pz)))
            rings.append(ring)
        blade = loft(f'blade{i}', rings, close_caps=True)
        shade_smooth(blade, 55)
        assign(blade, mat)
        parts.append(blade)

    root = join_objects(parts, 'grass_tuft')
    print(f'  grass tris: {tri_count():,}')
    export_glb(os.path.join(OUT_DIR, 'grass_tuft.glb'), [root])


def build_flower():
    """小花：五瓣 + 黄心 + 细茎，卡通点景"""
    reset_scene()
    petal = pbr('FlowerPetal', (0.980, 0.520, 0.640, 1), roughness=0.72)
    heart = pbr('FlowerHeart', (0.990, 0.820, 0.260, 1), roughness=0.68)
    stem = pbr('FlowerStem', (0.280, 0.600, 0.230, 1), roughness=0.84)
    parts = []

    # 茎
    st = tube(Vector((0, 0, 0)), Vector((0, 0, 0.24)), 0.010, sections=6,
              name='stem', mat=stem)
    if st:
        parts.append(st)

    # 花瓣：五片压扁的椭球，绕中心排一圈
    for i in range(5):
        ang = 2 * math.pi * i / 5
        c = Vector((math.cos(ang) * 0.045, math.sin(ang) * 0.045, 0.255))
        p = sphere(f'petal{i}', c, 0.042, seg=12, rings=8,
                   scale=(1.0, 1.0, 0.42))
        shade_smooth(p, 60)
        assign(p, petal)
        parts.append(p)

    # 花心
    h = sphere('heart', Vector((0, 0, 0.268)), 0.026, seg=12, rings=8,
               scale=(1, 1, 0.62))
    shade_smooth(h, 60)
    assign(h, heart)
    parts.append(h)

    root = join_objects(parts, 'flower')
    print(f'  flower tris: {tri_count():,}')
    export_glb(os.path.join(OUT_DIR, 'flower.glb'), [root])


# ══════════════════════════════════════════════════════════════
def build_rocks():
    """岩石：融合团块 + 面片化的棱面。

    卡通岩石的要点是「块面清楚」：用 Decimate 把平滑的团块
    打回低多边形，每个面就是一块色块，这是动画里石头的样子。
    写实的那种细碎噪声在这里只会变成脏点。
    """
    for tag, (n, scale, seed) in {'a': (2, 0.55, 501), 'b': (3, 1.05, 502)}.items():
        reset_scene()
        # 偏冷的灰，不是中性灰：中性灰在暖光下会显得脏
        mat = pbr('Rock', (0.470, 0.490, 0.520, 1), roughness=0.88)
        rnd = random.Random(seed)
        elems = []
        for i in range(n + 1):
            off = Vector((rnd.uniform(-0.5, 0.5), rnd.uniform(-0.4, 0.4),
                          rnd.uniform(-0.2, 0.35))) * scale
            elems.append((off, scale * rnd.uniform(0.72, 1.05),
                          (rnd.uniform(0.9, 1.3), rnd.uniform(0.9, 1.3), 0.72)))
        ob = metaball_blob(f'rock_{tag}', elems, resolution=scale * 0.06,
                           smooth_iter=1)

        # 低频起伏做出大块面
        add_displace(ob, noise_texture(f'RockBig_{tag}', 2.6 / scale, 3, 0.5),
                     scale * 0.26)
        apply_modifiers(ob)

        # Decimate：这一步才是卡通感的关键——把平滑曲面削成棱面
        dec = ob.modifiers.new('Decimate', 'DECIMATE')
        dec.decimate_type = 'COLLAPSE'
        dec.ratio = 0.10 if tag == 'a' else 0.07
        apply_modifiers(ob)
        # 平面着色（不平滑）→ 每个三角面一块色
        for p in ob.data.polygons:
            p.use_smooth = False

        # 压平底部，坐在地上
        bm = bmesh.new()
        bm.from_mesh(ob.data)
        for v in bm.verts:
            if v.co.z < 0:
                v.co.z *= 0.15
        bm.to_mesh(ob.data)
        bm.free()
        ob.data.update()

        assign(ob, mat, smooth=False)
        ob.name = f'rock_{tag}'
        print(f'  rock_{tag} tris: {tri_count():,}')
        export_glb(os.path.join(OUT_DIR, f'rock_{tag}.glb'), [ob])


# ══════════════════════════════════════════════════════════════
def build_lamp():
    """路灯：锥形杆 + 弧形挑臂 + 灯头（灯罩 / 发光面分离，便于夜间点亮）"""
    reset_scene()
    metal = pbr('LampPole', (0.235, 0.250, 0.278, 1), roughness=0.42, metallic=0.65)
    dark = pbr('LampDark', (0.100, 0.108, 0.122, 1), roughness=0.52, metallic=0.5)
    glass = pbr('LampGlass', (1.0, 0.955, 0.860, 1), roughness=0.08,
                emission=(1.0, 0.94, 0.80), emission_strength=0.0,
                transmission=0.55)

    parts = []
    # 基座
    base = cylinder('lampBase', 0.145, 0.16, location=(0, 0, 0.08), verts=20)
    shade_smooth(base)
    assign(base, dark)
    parts.append(base)

    # 柱（锥形，上细下粗）
    H = 6.2
    ring_pts = []
    N = 14
    for i in range(N + 1):
        t = i / N
        r = 0.088 * (1 - t * 0.48)
        ring_pts.append((Vector((0, 0, 0.16 + t * (H - 0.16))), r, r))
    pole, pr, _ = loft_spine('lampPole', ring_pts, sides=16)
    cap_spine(pole, pr)
    shade_smooth(pole, 46)
    assign(pole, metal)
    parts.append(pole)

    # 弧形挑臂（向 -X 伸出，道路在那一侧）
    arm_pts = []
    for i in range(13):
        t = i / 12
        ang = t * math.pi * 0.46
        x = -0.10 - math.sin(ang) * 1.02
        z = H + 0.06 + (1 - math.cos(ang)) * 0.30
        arm_pts.append(Vector((x, 0, z)))
    arm = tube_along('lampArm', arm_pts,
                     [0.052 - t * 0.026 for t in [k / 12 for k in range(13)]],
                     sections=12)
    shade_smooth(arm)
    assign(arm, metal)
    parts.append(arm)

    # 灯头：壳体 + 发光面
    head_c = arm_pts[-1] + Vector((0.02, 0, -0.075))
    head_shell = rounded_box('lampHead', (0.325, 0.185, 0.075), 0.030,
                             location=head_c, rotation=(0, math.radians(-6), 0))
    assign(head_shell, dark)
    parts.append(head_shell)

    lens = rounded_box('lampLens', (0.285, 0.155, 0.018), 0.008,
                       location=head_c + Vector((0, 0, -0.042)),
                       rotation=(0, math.radians(-6), 0))
    assign(lens, glass)
    parts.append(lens)

    # 灯头小顶盖
    cap = rounded_box('lampCap', (0.20, 0.12, 0.030), 0.012,
                      location=head_c + Vector((0, 0, 0.048)))
    assign(cap, metal)
    parts.append(cap)

    root = join_objects(parts, 'lamp')
    print(f'  lamp tris: {tri_count():,}')
    export_glb(os.path.join(OUT_DIR, 'lamp.glb'), [root])


def build_guardrail():
    """公路波形护栏：一整段 4m，可首尾拼接"""
    reset_scene()
    metal = pbr('GuardRail', (0.520, 0.548, 0.580, 1), roughness=0.38, metallic=0.85)
    post_mat = pbr('GuardPost', (0.290, 0.310, 0.338, 1), roughness=0.44, metallic=0.70)

    parts = []
    L = 4.0
    # 波形板：沿 X 延伸（横向），波峰波谷在 Y 方向
    rings = []
    Nx = 22
    for i in range(Nx + 1):
        t = i / Nx
        x = (t - 0.5) * L
        ring = []
        # 截面：W 形（两个波峰）
        for k in range(15):
            u = k / 14
            w = math.sin(u * math.pi * 2.0) * 0.048
            ring.append(Vector((x, w, 0.72 + (u - 0.5) * 0.30)))
        rings.append(ring)
    rail = loft('railBeam', rings, close_caps=True)
    add_solidify(rail, 0.006, 0.0)
    apply_modifiers(rail)
    shade_smooth(rail, 40)
    assign(rail, metal)
    parts.append(rail)

    # 立柱（每 2m 一根）
    for x in (-L / 2 + 0.15, 0.0, L / 2 - 0.15):
        p = rounded_box(f'railPost{x:.1f}', (0.075, 0.075, 0.95), 0.010,
                        location=Vector((x, 0.055, 0.475)))
        assign(p, post_mat)
        parts.append(p)
        # 连接件
        br = rounded_box(f'railBr{x:.1f}', (0.055, 0.045, 0.075), 0.006,
                         location=Vector((x, 0.020, 0.74)))
        assign(br, post_mat)
        parts.append(br)

    root = join_objects(parts, 'guardrail')
    print(f'  guardrail tris: {tri_count():,}')
    export_glb(os.path.join(OUT_DIR, 'guardrail.glb'), [root])


def build_bollard():
    """轮廓柱（路缘反光柱）"""
    reset_scene()
    body_mat = pbr('BollardBody', (0.900, 0.910, 0.925, 1), roughness=0.36)
    cap_mat = pbr('BollardCap', (1.0, 0.35, 0.08, 1), roughness=0.22,
                  emission=(1.0, 0.35, 0.08), emission_strength=0.20)
    parts = []

    rings = []
    N = 8
    for i in range(N + 1):
        t = i / N
        r = 0.058 * (1 - t * 0.18)
        rings.append((Vector((0, 0, t * 0.855)), r, r))
    body, br, _ = loft_spine('bollardBody', rings, sides=14)
    cap_spine(body, br)
    shade_smooth(body, 46)
    assign(body, body_mat)
    parts.append(body)

    # 反光环 * 2
    for z in (0.66, 0.74):
        r = torus(f'boRefl{z}', 0.0565, 0.0075, location=(0, 0, z),
                  major_seg=16, minor_seg=6)
        shade_smooth(r)
        assign(r, cap_mat)
        parts.append(r)

    # 顶部圆头
    top = sphere('bollardTop', Vector((0, 0, 0.868)), 0.049,
                 seg=16, rings=12, scale=(1, 1, 0.7))
    assign(top, body_mat)
    parts.append(top)

    root = join_objects(parts, 'bollard')
    print(f'  bollard tris: {tri_count():,}')
    export_glb(os.path.join(OUT_DIR, 'bollard.glb'), [root])


def build_signpost():
    """绿色里程牌：杆 + 牌面（牌面用简单材质，文字在运行时贴图）"""
    reset_scene()
    metal = pbr('SignPole', (0.330, 0.348, 0.375, 1), roughness=0.40, metallic=0.80)
    green = pbr('SignGreen', (0.055, 0.320, 0.190, 1), roughness=0.44)
    white = pbr('SignWhite', (0.930, 0.935, 0.940, 1), roughness=0.40)
    parts = []

    for x in (-0.42, 0.42):
        p = tube(Vector((x, 0, 0)), Vector((x, 0, 2.05)), 0.038, sections=12,
                 name=f'signPole{x}', mat=metal)
        parts.append(p)

    board = rounded_box('signBoard', (1.12, 0.045, 0.62), 0.020,
                        location=Vector((0, 0, 1.78)))
    assign(board, green)
    parts.append(board)

    # 牌面白边
    for (w, h, x, z) in ((1.10, 0.030, 0, 0.62 + 1.78 - 0.31),
                         (1.10, 0.030, 0, 1.78 - 0.31)):
        e = rounded_box(f'signEdge{z:.2f}', (w, 0.048, h), 0.008,
                        location=Vector((x, 0, z)))
        assign(e, white)
        parts.append(e)

    root = join_objects(parts, 'signpost')
    print(f'  signpost tris: {tri_count():,}')
    export_glb(os.path.join(OUT_DIR, 'signpost.glb'), [root])


def build_windmill():
    """远景风车（剪影用，简化但正确）"""
    reset_scene()
    body = pbr('WindBody', (0.880, 0.878, 0.862, 1), roughness=0.62)
    dark = pbr('WindDark', (0.180, 0.195, 0.220, 1), roughness=0.55)
    parts = []

    # 塔身（锥形，八边）
    st = []
    N = 10
    for i in range(N + 1):
        t = i / N
        r = 2.05 * (1 - t * 0.56)
        st.append((Vector((0, 0, t * 24.0)), r, r))
    tower, tr, _ = loft_spine('windTower', st, sides=10)
    cap_spine(tower, tr)
    shade_smooth(tower, 40)
    assign(tower, body)
    parts.append(tower)

    # 机舱
    nac = rounded_box('windNacelle', (1.5, 2.6, 1.35), 0.30,
                      location=Vector((0, -0.55, 24.4)))
    assign(nac, body)
    parts.append(nac)

    # 轮毂
    hub = cylinder('windHub', 0.62, 0.75,
                   location=Vector((0, -1.95, 24.4)),
                   rotation=(math.radians(90), 0, 0), verts=20)
    shade_smooth(hub)
    assign(hub, dark)
    parts.append(hub)

    # 三片桨叶（扭转的细长叶）
    for i in range(3):
        ang = i * 2 * math.pi / 3
        blade_parts = []
        NB = 14
        rings = []
        for j in range(NB + 1):
            t = j / NB
            dist = 0.55 + t * 12.5
            # 翼型：根部窄、中段宽、尖端收
            chord = 1.55 * (0.26 + 0.85 * math.sin(math.pi * min(1.0, t * 1.05)) ** 0.8)
            chord *= (1 - t * 0.55)
            thick = 0.22 * (1 - t * 0.70)
            # 扭转
            twist = math.radians(-16 + t * 20)
            ring = []
            for k in range(10):
                u = k / 9
                a = 2 * math.pi * u
                cy = math.cos(a) * chord * 0.5
                cz = math.sin(a) * thick * 0.5
                # 扭转
                ry = cy * math.cos(twist) - cz * math.sin(twist)
                rz = cy * math.sin(twist) + cz * math.cos(twist)
                ring.append(Vector((0, ry, dist + rz)))
            rings.append(ring)
        blade = loft(f'blade{i}', rings, close_caps=True)
        shade_smooth(blade)
        assign(blade, body)
        blade_parts.append(blade)

        holder = join_objects(blade_parts, f'windBlade{i}')
        holder.rotation_euler = (0, ang, 0)
        bpy.context.view_layer.objects.active = holder
        holder.location = Vector((0, -1.95, 24.4))
        holder.select_set(True)
        bpy.ops.object.transform_apply(location=True, rotation=True)
        holder.select_set(False)
        parts.append(holder)

    root = join_objects(parts, 'windmill')
    root.name = 'windmill'
    print(f'  windmill tris: {tri_count():,}')
    export_glb(os.path.join(OUT_DIR, 'windmill.glb'), [root])


def build_mountain():
    """远山：低多边形棱面山 + 平涂雪帽。

    动画里的远山不是「起伏的地形」，是几个大三角面拼出来的剪影。
    所以这里刻意用低面数 + 平面着色，让每座山只有几块明暗。
    """
    reset_scene()
    rock = pbr('MtnRock', (0.330, 0.430, 0.560, 1), roughness=0.92)
    snow = pbr('MtnSnow', (0.930, 0.955, 0.985, 1), roughness=0.76)

    bpy.ops.mesh.primitive_cone_add(vertices=9, radius1=58, radius2=0,
                                   depth=112, location=(0, 0, 56))
    mtn = bpy.context.active_object
    mtn.name = 'mountain'

    # 少量细分 + 大尺度位移：做出不对称的山脊，而不是正圆锥
    add_subsurf(mtn, 2)
    apply_modifiers(mtn)
    add_displace(mtn, noise_texture('MtnRidge', 0.045, 2, 0.55), 21.0)
    apply_modifiers(mtn)

    # 削面：远山只需要剪影，低模反而更「动画」
    dec = mtn.modifiers.new('Decimate', 'DECIMATE')
    dec.decimate_type = 'COLLAPSE'
    dec.ratio = 0.16
    apply_modifiers(mtn)
    for p in mtn.data.polygons:
        p.use_smooth = False

    # 材质：按高度分雪线
    assign(mtn, rock, smooth=False)
    idx_snow = add_material_slot(mtn, snow)
    for p in mtn.data.polygons:
        c = p.center
        if c.z > 62 + 9 * math.sin(c.x * 0.05) * math.cos(c.y * 0.04):
            if p.normal.z > 0.10:
                p.material_index = idx_snow

    print(f'  mountain tris: {tri_count():,}')
    export_glb(os.path.join(OUT_DIR, 'mountain.glb'), [mtn])


if __name__ == '__main__':
    os.makedirs(OUT_DIR, exist_ok=True)
    for fn in (build_pine, build_broad, build_bush, build_grass, build_flower,
               build_rocks, build_lamp, build_guardrail, build_bollard,
               build_signpost, build_windmill, build_mountain):
        print(f'▶ {fn.__name__}')
        fn()
    print('\n完成')
