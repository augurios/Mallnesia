"""Builds the floor plans (floor1_plan.png/.json ... floor3_plan.png/.json) next to this script.

Run:  python3 build_floorplans.py      (needs Pillow)

All three floors share one layout. Floor 1 has the entrance lobby at the south end;
floors 2 and 3 replace it with a food court (restaurant windows instead of stores along
the sides, balconies instead of the main doors and street access).

Meters, x east, y north, origin = south-west corner of the real building footprint
(footprint_osm.json). Every box edge is a multiple of 3 m, except the 45-degree south-west diagonal hall,
the lobby / food court outline and the curved edge of the garden pit (floor 1, Atrium A).
"""
import json
import os
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
# the bathrooms' rooms, walls and fixtures (read here for the rooms and walls; scripts/build-props.mts places the fixtures)
with open(os.path.join(HERE, "baths.json")) as _fh:
    BATHS = json.load(_fh)

# id, label, x0, x1, y0, y1, kind
BOXES = [
    ("atrium_b", "Atrium B (open void)", 51, 78, 123, 159, "void"),
    ("cross_corridor", "Cross-corridor", 51, 78, 111, 123, "hall"),
    ("atrium_a", "Atrium A (open void)", 51, 78, 51, 105, "void"),
    ("south_hall", "South hall (below Atrium A)", 45, 78, 45, 51, "hall"),
    ("south_shop_1", "Shop (west, aligned with the Atrium A stairs and the atrium's west side)", 51, 60, 36, 45, "shop"),
    ("south_pass_1", "Passage between the west and east shops (9 m; the middle shop went in the v3 cut)", 60, 69, 36, 45, "hall"),
    ("south_shop_3", "Shop (east)", 69, 78, 36, 45, "shop"),
    ("b_elevators", "Elevator pair (B, north tower, east of its stairs), on the north hall", 63, 72, 153, 159, "elevator"),
    ("b_stairs", "Stairs (B, north tower, beside its elevators), on the north hall", 57, 63, 153, 159, "stairs"),
    ("b_kiosk_spot_w", "Kiosk spot (empty floor, for a future kiosk), west of the north tower", 51, 57, 153, 159, "hall"),
    ("b_kiosk_spot_e", "Kiosk spot (empty floor, for a future kiosk), east of the north tower", 72, 78, 153, 159, "hall"),
    ("b_center_stair", "Center curved stair (B, S), on the cross-corridor", 60, 69, 123, 132, "stairs"),
    ("a_escalators", "Escalators: two crossed up/down pairs, 1->2 with 2->3 stacked right above it; every up one climbs west to east, every down one rises from east to west, between the west and east halls", 51, 78, 105, 111, "escalator"),
    ("a_stairs", "Stairs (A, south tower, beside its elevators), on the south hall; also a sealed flight set down to a future lower level", 57, 63, 51, 57, "stairs"),
    ("a_elevators", "Elevator pair (A, south tower, east of its stairs), on the south hall", 63, 72, 51, 57, "elevator"),
    ("a_kiosk_spot_w", "Kiosk spot (empty floor, for a future kiosk), west of the south tower", 51, 57, 51, 57, "hall"),
    ("a_kiosk_spot_e", "Kiosk spot (empty floor, for a future kiosk), east of the south tower", 72, 78, 51, 57, "hall"),
    # west side, west to east
    ("parking", "Parking lot / garage side", 3, 15, 84, 183, "garage"),
    ("west_n", "W1 stores north", 15, 27, 117, 159, "shop"),
    ("hall_ew_garage", "East-west hall to the garage", 15, 45, 111, 117, "hall"),
    ("west_hall_outer", "West hall (outer)", 27, 33, 65, 159, "hall"),  # starts on the diagonal hall's corner (27, 65), no notch past its wall
    ("west_2n", "W2 stores north", 33, 45, 117, 159, "shop"),
    ("west_hall_inner", "West hall (next to the atriums), runs down to the lobby / food court", 45, 51, 30, 159, "hall"),
    # east side
    ("east_hall", "East hall", 78, 84, 36, 165, "hall"),
    ("east_stores", "East stores (north of the short hall, up to the north hall)", 84, 96, 39, 159, "shop"),
    ("east_side_south", "East block south of the short hall (continues along the lobby / food court)", 84, 96, 18, 33, "side"),
    ("east_spur", "Short hall east to the SE bathrooms", 84, 96, 33, 39, "hall"),
    ("se_bath", "Bathrooms (SE)", 96, 108, 30, 45, "bath"),
    ("secret_hall", "Secret hallway (game): SE bathrooms to NE bathrooms", 96, 99, 45, 147, "secret"),
    ("ne_bath", "Bathrooms (NE), door on the north hall", 96, 108, 147, 159, "bath"),
    # north
    ("hall_north", "North hall (ends at a store wall)", 15, 108, 159, 165, "hall"),
    ("top_left_block", "Top-left block", 15, 48, 165, 183, "shop"),
    ("nw_bath", "Bathrooms (NW)", 15, 27, 165, 174, "bath"),
    ("nw_stairs", "Stairs (NW)", 27, 36, 165, 174, "stairs"),
    ("n_hall_up", "Wide hall north", 48, 66, 165, 189, "hall"),
    ("big_store", "Big store", 66, 78, 165, 183, "shop"),
    ("n_hall_behind", "Hall behind the big store", 48, 84, 183, 189, "hall"),
    ("north_stores", "Store block along the outer (north) side of the hall behind the wide hall and big store", 48, 84, 189, 201, "shop"),
    ("north_stores_w", "North stores, west end (wraps around the hall end)", 36, 48, 183, 201, "shop"),
    ("north_stores_e", "North stores, east end (wraps around the hall end)", 84, 96, 183, 201, "shop"),
    ("n_hall_down", "Hall down beside the NE block", 78, 84, 165, 189, "hall"),
    ("ne_block", "NE store block", 84, 102, 165, 183, "shop"),
    ("ne_end_store", "Store closing the north hall", 108, 120, 153, 171, "shop"),
    # south
    ("walkin_kiosk", "Walk-in kiosk (island in the lobby / food court)", 66, 75, 15, 21, "shop"),
    ("west_side_south", "West block: the diagonal stores continue south along the lobby / food court", 45, 57, 1, 30, "side"),
]

# floor 1: between the main doors the outline steps out round the kiosk set corner-on to the diagonal (its street-side
# faces, which the shutters run round: ENTRANCE_KIOSK in src/engine/shutters-geom.ts, where these points come from)
ENTRANCE_KIOSK = {"sw": (75.46, 8.15), "out": (78.85, 8.46), "ne": (78.54, 11.85), "c": (77, 10), "rot": 95.19, "half": 1.55}
SOUTH_AREA = [(57, 1), (66, 0.5), (72, 4), ENTRANCE_KIOSK["sw"], ENTRANCE_KIOSK["out"], ENTRANCE_KIOSK["ne"], (82, 16), (84, 18), (84, 36), (51, 36), (51, 30), (57, 30)]

# Floors 2 and 3: the food court's south-east corner holds two restaurant units (decided by Augusto, 2026-12-13). The
# east block's face (x 84) runs on south to P, and from P a 4.5 m face runs back south-west along the diagonal's line
# (the direction of (72, 4) -> (82, 16)) to Q; the units stand 2 m deep behind both faces (SE_CORNER). From Q the food
# court meets the diagonal again at R, square to it; the balcony ends there.
_DIAG = (10 / 15.6205, 12 / 15.6205)  # along the diagonal, south-west to north-east
_OUT = (_DIAG[1], -_DIAG[0])  # square to it, out of the food court
_P = (84, 13.5)
_Q = (round(_P[0] - 4.5 * _DIAG[0], 2), round(_P[1] - 4.5 * _DIAG[1], 2))
_R = (round(_Q[0] - 3.14 * _OUT[0], 2), round(_Q[1] - 3.14 * _OUT[1], 2))  # on the diagonal
_O = (81.66, 9.59)  # where the line R -> Q meets the balcony's outer edge
SOUTH_AREA_UP = [(57, 1), (66, 0.5), (72, 4), _R, _Q, _P, (84, 36), (51, 36), (51, 30), (57, 30)]
SE_CORNER = [_Q, _P, (84, 18), (86, 18), (round(_P[0] + 2 * _OUT[0], 2), round(_P[1] + 2 * _OUT[1], 2)), (round(_Q[0] + 2 * _OUT[0], 2), round(_Q[1] + 2 * _OUT[1], 2))]


def UV(u, v):
    # 45-degree frame of the diagonal hall: u = x - y (along the hall), v = x + y (across it)
    return (round((u + v) / 2, 1), round((v - u) / 2, 1))


POLYS = [
    ("west_s", "W1 stores south (runs down to the diagonal stores)", [(15, 111), (27, 111), (27, 65), (21, 59), (15, 59)], "shop"),
    ("west_2s", "W2 stores south (runs down to the diagonal hall)", [(33, 111), (45, 111), (45, 55), (33, 67)], "shop"),
    ("south_area", "Entrance lobby", SOUTH_AREA, "hall"),
    ("sw_diag_hall", "Diagonal hall (45 degrees) from the outer west hall to the inner west hall", [(27, 65), (27, 73), (45, 55), (45, 47)], "hall"),
    ("sw_stores_w", "Diagonal hall stores, west part", [UV(-38, 80), UV(-38, 92), UV(-13, 92), UV(-13, 80)], "side"),
    ("sw_stores_e", "Diagonal hall stores, east part", [UV(-5, 80), UV(-5, 92), (45, 47), (45, 35)], "side"),
    ("sw_spur", "Short hall to the side door (between the two stores)", [UV(-13, 72), UV(-13, 92), UV(-5, 92), UV(-5, 72)], "hall"),
]


def pit_outline():
    """The garden pit in Atrium A (floor 1 only; reference/other photos/OldAtriumNorthToSouth, AtriumGarden1/2): a sunken
    garden one floor down, in front of the south tower (north of it). Straight south edge along the tower, short straight
    sides, then a half ellipse to the north. 17 m wide (x 56 to 73, centred on the tower), 10 m deep (y 57 to 67)."""
    import math
    cx, cy, a, b = 64.5, 59, 8.5, 8
    pts = [(56, 57), (73, 57)]
    n = 24
    for k in range(n + 1):
        t = math.pi * k / n
        pts.append((round(cx + a * math.cos(t), 3), round(cy + b * math.sin(t), 3)))
    return pts


def fc_opening_outline():
    """The opening in the floor 3 food court round the food court stairs (photo stairs_southern-to-foodcourt: a curved
    opening with a white fascia and a glass rail). Tight round the stairs (decided by Augusto): a D 30 cm clear of them,
    straight on the south at the top of the flights (y 23, where the floor 3 landing ends), straight sides along the two
    lanes (x 72 to 78) as far as the round landing's centre (y 28), then a half circle round the landing (radius 3)."""
    import math
    gap = 0.3
    x0, x1, y0, ys = 72 - gap, 78 + gap, 23, 28
    cx, r = (x0 + x1) / 2, (x1 - x0) / 2
    pts = [(x0, y0), (x1, y0)]
    n = 32
    for k in range(n + 1):
        t = math.pi * k / n
        pts.append((round(cx + r * math.cos(t), 3), round(ys + r * math.sin(t), 3)))
    return pts


FC_OPENING = ("fc_opening", "Opening round the food court stairs (floor 3 only; open to floor 2, glass rail round it)", fc_opening_outline(), "opening")

PIT = ("garden_pit", "Garden pit: sunken garden one floor down, in front of the south tower (floor 1 only; open to below, glass rail round it)", pit_outline(), "pit")

# intermittent elevators and stairs (mechanic: the mall makes them appear and disappear), on every floor.
# Drawn over the store blocks they sit in; not walkable (like other stairs and elevators).
INTERMITTENT = [
    ("int_elevator_w2n", "Intermittent elevator, NW corner of W2 N, reached from the outer west hall", 33, 39, 153, 159, "intermittent"),
    ("int_elevator_w1n", "Intermittent elevator, south end of W1 N, reached from the garage hall", 21, 27, 117, 123, "intermittent"),
    ("int_stairs_w1s", "Intermittent stairs, north end of W1 S, reached from the garage hall", 15, 24, 105, 111, "intermittent"),
]

# floor 1: street doors; floors 2 and 3: balcony doors
DOORS_F1 = [
    ("main_entrance_1", "Main entrance, folding glass door 1 (south-west of the kiosk)", 74.5, 7),
    ("main_entrance_2", "Main entrance, folding glass door 2 (north-east of the kiosk)", 79.5, 13),
    ("side_exit", "Side exit (purple), end of the short hall") + UV(-9, 72),
    ("garage_open_1", "Parking-lot opening 1", 15, 162),
    ("garage_open_2", "Parking-lot opening 2", 15, 114),
]
DOORS_UP = [
    ("balcony_door_main", "Balcony door (where the main entrance is on floor 1)", 76, 10),
    ("garage_open_1", "Garage connection 1", 15, 162),
    ("garage_open_2", "Garage connection 2", 15, 114),
]

# balconies on floors 2 and 3: along the south and south-east outer wall of the food court,
# and a small one at the end of the short hall
BALCONIES = [
    ("balcony_south", "Balcony along the south and south-east wall",
     [(57, -3), (66, -3.6), (73, 0), _O, _R, (72, 4), (66, 0.5), (57, 1)], "balcony"),
    ("balcony_side", "Small balcony at the end of the short hall",
     [UV(-13, 72), UV(-5, 72), UV(-5, 66), UV(-13, 66)], "balcony"),
]

COLORS = {"void": "#cfe3ff", "hall": "#f4f4f4", "elevator": "#ff9a9a", "stairs": "#e0c8a0",
          "escalator": "#ffe680", "shop": "#dcdcdc", "bath": "#9be29b", "restroom": "#c4f0c4", "garage": "#c9c9d8",
          "secret": "#e3c9f0", "intermittent": "#d6b3ff", "cinema_lobby": "#e4dcf5", "cinema_hall": "#e4dcf5", "cinema": "#8a8aa8", "kiosk": "#f7d774", "machines": "#f0a8d0", "foodcourt": "#fff0cc", "restaurant": "#f2b8a0", "wall": "#9a9a9a", "balcony": "#bfe6dc", "restaurant_open": "#fbd9c8", "bridge": "#fff6e0", "office": "#b9d3e8", "closet": "#a8c8c0", "pit": "#8fc79a", "opening": "#cfe3ff"}
WALKABLE = {"office", "closet", "cinema_lobby", "cinema_hall", "void", "hall", "bath", "restroom", "garage", "secret", "foodcourt", "balcony", "restaurant_open", "bridge"}


def north_floor2(items):
    """Floor 2 north end: a narrow (6 m) hall runs all the way north to a possible exit, and six square shops
    (two rows of three) separated by passages replace the big store."""
    out = []
    for it in items:
        i = it[0]
        if i == "big_store":
            continue
        if i == "n_hall_up":
            it = (i, "Narrow hall north (6 m), runs to a possible exit at the north end", ("box", (48, 54, 165, 201)), "hall")
        elif i == "north_stores":
            it = (i, "North stores (the narrow hall cuts through the west end)", ("box", (54, 84, 189, 201)), "shop")
        out.append(it)
    # two rows of 6 m x 6 m square shops on the 3 m grid, 3 m between the rows, 3 m passages between columns
    # (3 x 6 + 2 x 3 = 24 m, one column went in the v3 cut); the 3 m left behind the back row joins the hall behind
    for n in range(3):
        x0 = 54 + n * 9
        out.append(("shop_n%d_a" % (n + 1), "Shop %dA (floor 2, 6 m square, front row)" % (n + 1), ("box", (x0, x0 + 6, 165, 171)), "shop"))
        out.append(("shop_n%d_b" % (n + 1), "Shop %dB (floor 2, 6 m square, back row)" % (n + 1), ("box", (x0, x0 + 6, 174, 180)), "shop"))
    for x0 in (60, 69):
        out.append(("passage_n_%d" % x0, "3 m passage between shop columns", ("box", (x0, x0 + 3, 165, 183)), "hall"))
    out.append(("gap_n", "3 m gap between the shop rows", ("box", (54, 78, 171, 174)), "hall"))
    out.append(("strip_n", "3 m strip behind the back row (joins the hall behind)", ("box", (54, 78, 180, 183)), "hall"))
    return out


def north_cinema(items):
    """Floor 3, north part (east of the top-left block up to the NE block): a cinema food station in the
    middle with two wide cinemas on its sides, which also run behind it."""
    drop = {"n_hall_up", "big_store", "n_hall_behind", "north_stores", "n_hall_down"}
    # v3 cut: the cinema keeps its 48 m and moves 6 m west; the blocks on each side lose 6 m
    side = {
        "top_left_block": ("box", (15, 42, 165, 183)),
        "north_stores_w": ("box", (36, 42, 183, 201)),
        "north_stores_e": ("box", (90, 96, 183, 201)),
        "ne_block": ("box", (90, 102, 165, 183)),
    }
    out = [(i, l, side.get(i, s), k) for i, l, s, k in items if i not in drop]
    out.append(("cinema_lobby", "Cinema concourse (in front of the stores, the food station and the cinema entrances)", ("box", (42, 90, 165, 171)), "cinema_lobby"))
    out.append(("cinema_food", "Cinema food stand (middle, wide counter faces the concourse)", ("box", (54, 78, 171, 189)), "kiosk"))
    out.append(("cinema_1", "Cinema 1 (west of the food stand, and behind it)", ("poly", [(42, 171), (54, 171), (54, 189), (66, 189), (66, 201), (42, 201)]), "cinema"))
    out.append(("cinema_2", "Cinema 2 (east of the food stand, and behind it)", ("poly", [(90, 171), (78, 171), (78, 189), (66, 189), (66, 201), (90, 201)]), "cinema"))
    # short hallways north into each cinema, either side of the stand, ending at the screen room's doors (y 177)
    out.append(("cinema_hall_1", "Hallway to cinema 1's doors (west of the food stand)", ("box", (48, 54, 171, 177)), "cinema_hall"))
    out.append(("cinema_hall_2", "Hallway to cinema 2's doors (east of the food stand)", ("box", (78, 84, 171, 177)), "cinema_hall"))
    return out


def floor_items(floor):
    """Boxes and polygons for one floor, as (id, label, shape, kind) with shape ('box', ...) or ('poly', ...)."""
    items = []
    side_kind = "shop" if floor == 1 else "restaurant"
    for i, l, a, b, c, d, k in BOXES:
        if k == "side":
            k = side_kind
            if floor > 1:
                l = l.replace("West block", "Restaurant windows (west)").replace("East block", "Restaurant windows (east)")
        if floor > 1 and i == "walkin_kiosk":
            # the food court stairs (photo stairs_southern-to-foodcourt): a dog-leg like the towers', two 3 m lanes running
            # north, foot (floor 2) and top (floor 3) at the south end, the round landing to the north (it sticks out past
            # the box to y 31). Built by scripts/blockout/fcstair.mts.
            i, l, k = "fc_stairs", "Food court stairs between floors 2 and 3 (replaces the kiosk; round landing to the north, to y 31)", "stairs"
            a, b = 72, 78
            c, d = 21.5, 27.5
        if floor == 1 and i == "walkin_kiosk":
            # the lobby has free-standing glass kiosks, not a block of shops (photos entrance_concourse-near-entrance,
            # hall_entrance-to-atrium-east): the block is open floor and the kiosks are kit pieces on it (props.json)
            l, k = "Open floor where the walk-in kiosk block stood (glass kiosks on it are kit pieces)", "hall"
        if floor > 1 and i.startswith("south_shop_"):
            if floor == 2:
                # a square dessert kiosk, 5 m, in the middle of the block, open floor round it (decided by Augusto, 2026-12-13)
                items.append((i, "Open floor round the kiosk", ("box", (a, b, c, d)), "hall"))
                i, l, k = i.replace("south_shop_", "kiosk_"), "Kiosk (square, served from all round)", "kiosk"
                a, b, c, d = a + 2, b - 2, c + 2, d - 2
            else:
                # candy and toy coin machines (photo stairs_southern-to-foodcourt): the block is open floor and the
                # machines are kit pieces standing on it (docs/floorplans/props.json), as on floor 2
                l, k = "Candy / toy coin machines (open floor; the machines are kit pieces)", "hall"
        if floor == 2 and i == "west_side_south":
            c = 7  # the south end of this block is the small open restaurant below
            l = "Restaurant windows (west), north of the small open restaurant"
        items.append((i, l, ("box", (a, b, c, d)), k))
    if floor == 2:
        items.append(("secret_2_room", "Small open restaurant: walk-in room joining the secret hallway to the food court", ("box", (45, 57, 1, 7)), "restaurant_open"))
        items = north_floor2(items)
    if floor == 3:
        items = north_cinema(items)
    for i, l, p, k in POLYS:
        if i == "south_area" and floor > 1:
            l, k, p = "Food court (seating)", "foodcourt", SOUTH_AREA_UP
        if i == "sw_spur" and floor > 1:
            # no short hall / side exit on upper floors: the restaurant windows run unbroken
            p = [UV(-13, 80), UV(-13, 92), UV(-5, 92), UV(-5, 80)]
            l, k = "Restaurant windows between the two diagonal blocks (no short hall)", "restaurant"
        if k == "side":
            k = side_kind
            if floor > 1:
                l = "Restaurant windows along the diagonal hall" + l[l.index(","):]
        if i == "sw_diag_hall" and floor > 1:
            # the food court's restaurant row goes on round the west hall's end and up the diagonal hall to its far end
            # (decided by Augusto, 2026-12-13): the hall is food court, for the units' height (the food court's ceiling)
            l, k = "Diagonal hall, lined with restaurant units (food court ceiling)", "foodcourt"
        items.append((i, l, ("poly", p), k))
    if floor > 1:
        for i, l, p, k in BALCONIES:
            if i == "balcony_side":
                continue
            items.append((i, l, ("poly", p), k))
        items.append(("se_corner", "Restaurant windows in the food court's south-east corner (one facing west, one facing north-west)", ("poly", SE_CORNER), "restaurant"))
        # the west hall's south end, from the food court up past the diagonal hall's mouth: food court, like the diagonal
        items.append(("west_hall_fc", "Food court, the west hall's south end (restaurant units on its west side)", ("box", (45, 51, 30, 55)), "foodcourt"))
        # its south-west corner holds a closed unit, for rent (decided by Augusto, 2026-12-13): a solid block in the
        # notch west of it, plain ("wall", so the restaurant row's bays don't run into it), the unit placed by props.json
        items.append(("west_corner_unit", "Closed restaurant unit (for rent) in the west hall's south-west corner, facing east", ("box", (40, 45, 30, 35)), "wall"))
        # Floor 2: the east stores' south end is two more restaurant units, facing the east hall (decided by Augusto,
        # 2026-12-13; floor 3 keeps its stores there); that end of the east hall is food court (its ceiling, so the units
        # fit). The short hall to the SE bathrooms is plain wall on both sides, both floors (decided by Augusto, 2026-12-13):
        # a strip of "wall" between it and a restaurant block.
        if floor == 2:
            items.append(("east_stores_rest", "Restaurant windows (east), the south end of the east stores, facing the east hall", ("box", (84, 96, 39, 48.5)), "restaurant"))
            items.append(("east_hall_fc", "Food court, the east hall's south end, in front of those restaurant units", ("box", (78, 84, 36, 48.5)), "foodcourt"))
            items.append(("east_spur_wall_n", "Plain wall, north side of the short hall to the SE bathrooms", ("box", (84, 96, 39, 39.5)), "wall"))
        items.append(("east_spur_wall_s", "Plain wall, south side of the short hall to the SE bathrooms", ("box", (84, 96, 32.5, 33)), "wall"))
    for i, l, a, b, c, d, k in INTERMITTENT:
        items.append((i, l, ("box", (a, b, c, d)), k))
    if floor == 1:
        # drawn over the atrium (the blockout cuts it out of the atrium floor: scripts/blockout/pit.mts)
        items.append((PIT[0], PIT[1], ("poly", PIT[2]), PIT[3]))
    if floor == 3:
        # the opening in the floor 3 food court round the food court stairs (scripts/blockout/fcstair.mts)
        items.append((FC_OPENING[0], FC_OPENING[1], ("poly", FC_OPENING[2]), FC_OPENING[3]))
    if floor > 1:
        # the secret hallway moves on the upper floors
        items = [it for it in items if it[0] != "secret_hall"]
        if floor == 2:
            items.append(("secret_2_south", "Secret hallway (floor 2): from the south-west end of the restaurants...", ("box", (12, 45, 1, 4)), "secret"))
            items.append(("secret_2_west", "Secret hallway (floor 2): ...north along the garage side to the south end of the parking strip (y 84), where a door leads into the garage level", ("box", (12, 15, 4, 84)), "secret"))
        else:
            items.append(("secret_3_nw", "Secret hallway (floor 3): from the NW bathrooms, up through the top-left block", ("box", (15, 18, 174, 201)), "secret"))
            items.append(("secret_3_north", "Secret hallway (floor 3): east behind the cinema", ("box", (18, 111, 198, 201)), "secret"))
            # its south end (y 147 to 150) meets the end of the NE bathrooms' entry hall (baths.json), the stub's only way in
            items.append(("secret_3_east", "Secret hallway (floor 3): down the east side to the NE bathrooms' entry hall", ("box", (108, 111, 147, 198)), "secret"))
    # fixtures from the reference photos (see reference/photo_map.md)
    items.append(("w2n_wood_kiosk", "Wood kiosk beside the W2 N elevator bank, facing the west hall", ("box", (33, 36, 147, 153)), "kiosk"))
    if floor == 1:
        items.append(("bank", "Bank: first store east of the main entrance", ("box", (84, 96, 18, 27)), "shop"))
    # the escalators' landings (scripts/blockout/escalators.mts), 3 m deep, at both ends of floors 2 and 3 (each pair
    # is a cross, so every floor has an escalator end at both ends). Floor 2's are under floor 3's, so all are halls.
    if floor in (2, 3):
        items.append((f"esc_landing_{floor}w", f"Escalator landing (floor {floor}, west end)", ("box", (51, 54, 105, 111)), "hall"))
        items.append((f"esc_landing_{floor}e", f"Escalator landing (floor {floor}, east end)", ("box", (75, 78, 105, 111)), "hall"))
    if floor == 2:
        # 6 m wide (grown north from y 135 to 147), no ceiling. The arc cut into its south edge between the
        # columns (the inward D) and the four columns with balls are added by scripts/blockout/bridge.mts.
        items.append(("atrium_b_bridge", "Bridge (cross corridor) over Atrium B, floor 2, open to the roof", ("box", (51, 78, 135, 147)), "bridge"))
    if floor == 3:
        # the west and east halls widen over the north corners of Atrium B, down to the bridge's north columns
        # (the box office counter that stood here was cut)
        items.append(("boxoffice_floor", "West hall extension over the NW corner of Atrium B, held by the bridge's north-west column", ("box", (51, 57, 148.5, 153)), "hall"))
        # the floor 3 floor over the white beams between the column pairs, joining the extensions (glass rails around)
        items.append(("bridge_strip_w", "Floor 3 hall over the west beam, between the bridge's west columns", ("box", (51, 53.5, 135, 148.5)), "hall"))
        items.append(("bridge_strip_e", "Floor 3 hall over the east beam, between the bridge's east columns", ("box", (75.5, 78, 135, 148.5)), "hall"))
        # the guard's office (decided by Augusto, 2026-11-22): the north end of W1 N, walled by the 0.5 m of store block left
        # around it, open only through a doorway onto the north hall. The camera console stands inside (src/engine/security.ts).
        items.append(("security_office", "Security guard's office (north end of W1 N): desk with the camera monitors", ("box", (15.5, 26.5, 150, 158.5)), "office"))
        items.append(("security_office_door", "Open doorway from the north hall into the security office", ("box", (23, 25, 158.5, 159)), "hall"))
        items.append(("atrium_b_ext_e", "East hall extension over the NE corner of Atrium B, held by the bridge's north-east column", ("box", (72, 78, 148.5, 153)), "hall"))
    # the bathrooms (baths.json): each bathroom area split into its entry hall (the area's own box, kind bath), a men's
    # and a women's room (kind restroom), and the walls between them (0.5 m, kind wall)
    for area in BATHS["areas"]:
        if floor not in area["floors"]:
            continue
        for r in area["rooms"]:
            x0, x1, y0, y1 = r["box"]
            items.append((r["id"], "Bathroom (%s), %s" % ("men's room" if r["who"] == "men" else "women's room", area["id"].upper()), ("box", (x0, x1, y0, y1)), "restroom"))
        for n, (x0, x1, y0, y1) in enumerate(area["walls"]):
            items.append(("%s_bath_wall_%d" % (area["id"], n + 1), "Bathroom wall (%s)" % area["id"].upper(), ("box", (x0, x1, y0, y1)), "wall"))
    if floor == 1:
        # the cleaning storeroom (decided by Augusto, 2026-12-29): the solid 3 x 3 m block at the south end of the SE
        # bathrooms' entry hall (baths.json, its first wall) is hollowed out, its 0.5 m walls kept (the men's room wall
        # is its east side). Its 1 m doorway is in its north wall, onto the entry hall, half a metre in from the west wall
        # (so the leaf, swung in, lies clear of that wall); the door in it is one only the mall opens (secret_doors.json, f1_closet). The night cleaner's log lies inside (src/engine/notes.ts, limpieza).
        items.append(("cleaning_closet", "Cleaning storeroom (floor 1, south end of the SE bathrooms' entry hall)", ("box", (96.5, 99, 30.5, 32.5)), "closet"))
        items.append(("cleaning_closet_door", "Doorway from the SE bathrooms' entry hall into the cleaning storeroom", ("box", (97, 98, 32.5, 33)), "closet"))
    return items


def inpoly(x, y, p):
    c = False
    j = len(p) - 1
    for i in range(len(p)):
        if (p[i][1] > y) != (p[j][1] > y) and x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]:
            c = not c
        j = i
    return c


def inside(shape, x, y):
    t, v = shape
    return (v[0] <= x < v[1] and v[2] <= y < v[3]) if t == "box" else inpoly(x, y, v)


def check(items, R=0.5):
    """Flood-fills the walkable cells and returns the number of separate walkable areas."""
    walk = set()
    for ix in range(-20, 300):
        for iy in range(-20, 420):
            x, y = ix * R + R / 2, iy * R + R / 2
            if any(k == "pit" and inside(s, x, y) for _, _, s, k in items):
                continue
            if any(k in WALKABLE and inside(s, x, y) for _, _, s, k in items):
                walk.add((ix, iy))
    seen, comps = set(), 0
    for c in walk:
        if c in seen:
            continue
        comps += 1
        stack = [c]
        seen.add(c)
        while stack:
            a = stack.pop()
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                b = (a[0] + dx, a[1] + dy)
                if b in walk and b not in seen:
                    seen.add(b)
                    stack.append(b)
    return comps


LABELS = {"secret_2_room": "open rest.", "east_stores_rest": "rest.", "atrium_b": "Atrium B", "atrium_a": "Atrium A", "cross_corridor": "cross-corridor", "parking": "garage side",
          "secret_hall": "secret", "big_store": "big store", "west_2n": "W2 N", "west_2s": "W2 S", "west_n": "W1 N",
          "west_s": "W1 S", "hall_north": "north hall", "ne_block": "NE block", "top_left_block": "top-left block",
          "north_stores": "stores", "north_stores_w": "stores", "north_stores_e": "stores", "walkin_kiosk": "kiosk", "fc_stairs": "stairs", 
          "nw_bath": "", "ne_bath": "", "se_bath": "", "nw_men": "M", "nw_women": "W", "ne_men": "M", "ne_women": "W", "se_men": "M", "se_women": "W", "b_center_stair": "center stair",
          "a_escalators": "escalators", "n_hall_up": "wide hall", "east_stores": "east stores", "ne_end_store": "store",
          "south_hall": "south hall", "south_shop_1": "shop", "south_shop_3": "shop",
          "east_hall": "east hall", "west_hall_inner": "west hall", "west_hall_outer": "west hall",
          "hall_ew_garage": "garage hall", "cinema_food": "cinema food", "cinema_hall_1": "", "cinema_hall_2": "", "boxoffice": "", "w2n_wood_kiosk": "", "main_entrance_kiosk": "", "bank": "bank", "atrium_b_bridge": "", "boxoffice_floor": "",  "int_elevator_w2n": "i-elev", "int_elevator_w1n": "i-elev", "int_stairs_w1s": "i-stairs", "balcony_south": "balcony", "balcony_side": "balcony", "security_office": "security", "security_office_door": "", "cleaning_closet": "", "cleaning_closet_door": "", "esc_landing_2w": "", "esc_landing_2e": "", "esc_landing_3w": "", "esc_landing_3e": ""}
VERTICAL = ("parking", "secret_hall", "east_hall", "west_hall_inner", "west_hall_outer", "west_2n", "west_2s")


def render(floor, items, doors):
    S, W, H = 7, 1200, 1680
    ox, oy = 100, H - 110

    def T(x, y):
        return (ox + x * S, oy - y * S)

    im = Image.new("RGB", (W, H), "white")
    dr = ImageDraw.Draw(im)
    f = ImageFont.load_default(size=15)
    fb = ImageFont.load_default(size=24)
    fs = ImageFont.load_default(size=13)
    for gx in range(0, 151, 3):
        dr.line([T(gx, 0), T(gx, 204)], fill=(236, 236, 236) if gx % 30 else (205, 205, 205))
    for gy in range(0, 204, 3):
        dr.line([T(0, gy), T(150, gy)], fill=(236, 236, 236) if gy % 30 else (205, 205, 205))
    for gx in range(0, 151, 30):
        dr.text((T(gx, 0)[0] - 8, oy + 6), str(gx), fill="black", font=f)
    for gy in range(0, 204, 30):
        dr.text((ox - 40, T(0, gy)[1] - 8), str(gy), fill="black", font=f)

    def rot_text(t, x, y):
        tt = Image.new("RGBA", (160, 24), (0, 0, 0, 0))
        ImageDraw.Draw(tt).text((0, 0), t, fill="black", font=f)
        tt = tt.rotate(90, expand=True)
        im.paste(tt, (int(x - 12), int(y - 60)), tt)

    # polygons first (south area, balconies), then boxes on top
    for i, l, (t, v), k in items:
        if t == "poly" and k not in ("pit", "opening"):
            dr.polygon([T(*q) for q in v], fill=COLORS[k], outline="black")
    for i, l, (t, v), k in items:
        if t == "box":
            x0, y0 = T(v[0], v[3])
            x1, y1 = T(v[1], v[2])
            dr.rectangle([x0, y0, x1, y1], fill=COLORS[k], outline="black")
    for i, l, (t, v), k in items:
        if k == "pit":
            dr.polygon([T(*q) for q in v], fill=COLORS[k], outline="black")
            px, py = T(64.5, 62)
            dr.text((px - 30, py - 8), "garden pit", fill="black", font=f)
        if k == "opening":
            dr.polygon([T(*q) for q in v], fill=COLORS[k], outline="black")
            px, py = T(73, 31)
            dr.text((px - 26, py - 8), "opening", fill="black", font=fs)
    # kiosk spots: empty floor kept for future kiosks, dotted outline
    for i, l, (t, v), k in items:
        if "kiosk_spot" in i:
            x0, y0 = T(v[0], v[3])
            x1, y1 = T(v[1], v[2])
            for xx in range(int(x0), int(x1) + 1, 6):
                dr.point([(xx, y0 + 2), (xx, y1 - 2)], fill=(200, 140, 0))
                dr.ellipse([xx - 1, y0 + 1, xx + 1, y0 + 3], fill=(200, 140, 0))
                dr.ellipse([xx - 1, y1 - 3, xx + 1, y1 - 1], fill=(200, 140, 0))
            for yy in range(int(y0), int(y1) + 1, 6):
                dr.ellipse([x0 + 1, yy - 1, x0 + 3, yy + 1], fill=(200, 140, 0))
                dr.ellipse([x1 - 3, yy - 1, x1 - 1, yy + 1], fill=(200, 140, 0))
            cx_, cy_ = T((v[0] + v[1]) / 2, (v[2] + v[3]) / 2)
            dr.text((cx_ - 14, cy_ - 14), "kiosk", fill=(150, 100, 0), font=fs)
            dr.text((cx_ - 12, cy_), "spot", fill=(150, 100, 0), font=fs)
    if floor == 1:
        # the entrance kiosk (a kit piece, not a plan block): a square corner-on to the diagonal between the doors
        import math
        (cx, cy), a, h = ENTRANCE_KIOSK["c"], math.radians(ENTRANCE_KIOSK["rot"]), ENTRANCE_KIOSK["half"]
        u, w = (math.cos(a), math.sin(a)), (-math.sin(a), math.cos(a))
        sq = [(cx + (su * u[0] + sw * w[0]) * h, cy + (su * u[1] + sw * w[1]) * h) for su, sw in ((1, 1), (-1, 1), (-1, -1), (1, -1))]
        dr.polygon([T(*q) for q in sq], fill=COLORS["kiosk"], outline="black")
    for i, l, (t, v), k in items:
        if t != "box":
            continue
        txt = LABELS.get(i)
        if i in ("east_side_south", "west_side_south"):
            txt = "restaurants" if floor > 1 else ("" if i == "east_side_south" else "stores")
        if floor == 2 and i == "n_hall_up":
            txt = "narrow hall"
        if i == "fc_stairs":
            txt = "stairs"
        if floor == 1 and i == "walkin_kiosk":
            txt = "kiosks"
        if floor > 1 and i.startswith("south_shop_"):
            txt = "kiosk" if floor == 2 else "machines"
        if txt:
            x, y = T((v[0] + v[1]) / 2, (v[2] + v[3]) / 2)
            if i in VERTICAL:
                rot_text(txt, x, y)
            elif i == "west_side_south" and floor > 1:
                rot_text(txt, x, y)
            else:
                dr.text((x - len(txt) * 4, y - 8), txt, fill="black", font=fb if i.startswith("atrium") else f)
    for i, l, (t, v), k in items:
        if i in ("west_s", "west_2s"):
            xs, ys = [q[0] for q in v], [q[1] for q in v]
            x, y = T((min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2 + 8)
            rot_text({"west_s": "W1 S", "west_2s": "W2 S"}[i], x, y)
        if i == "balcony_south":
            px, py = T(66, -1)
            dr.text((px - 20, py - 4), "balcony", fill="black", font=f)
    dr.text(T(60, 28), "entrance lobby" if floor == 1 else "food court", fill="black", font=f)
    dr.text(T(6, 52), "diagonal hall + " + ("stores" if floor == 1 else "restaurants"), fill="black", font=fs)
    if floor == 3:
        dr.text(T(49, 196), "cinema 1", fill="black", font=f)
        dr.text(T(71, 196), "cinema 2", fill="black", font=f)
    for i, l, x, y in doors:
        px, py = T(x, y)
        purple = i in ("side_exit", "balcony_door_side")
        dr.ellipse([px - 9, py - 9, px + 9, py + 9], fill=(150, 60, 200) if purple else (230, 120, 0), outline="black")
    dr.text((ox, 24), "Floor %d (3 m grid, meters, north up)" % floor, fill="black", font=fb)
    sub = ("Orange dot = door/opening, purple = side exit. Thin grid = 3 m, bold = 30 m." if floor == 1 else
           "Orange dot = door/opening, Red-orange = restaurant windows, teal = balconies. Thin grid = 3 m, bold = 30 m.")
    dr.text((ox, 56), sub, fill=(60, 60, 60), font=fs)
    if floor == 1:
        mx, my = T(76, 10)
        dr.text((mx - 50, my + 14), "main entrance", fill="black", font=f)
    im.save(os.path.join(HERE, "floor%d_plan.png" % floor))


def build(floor):
    items = floor_items(floor)
    doors = DOORS_F1 if floor == 1 else DOORS_UP
    if floor == 3:
        doors = doors + [("cinema_entrance_%d" % (n + 1), "Cinema %d doors, at the end of its hallway" % (n + 1), x, 177) for n, x in enumerate((51, 81))]
    if floor == 2:
        doors = doors + [("secret_door_restaurant", "Secret hallway opening into the small open restaurant", 45, 2.5)]
    if floor == 2:
        doors = doors + [("north_exit", "Possible exit at the north end of the narrow hall", 51, 201)]
    comps = check(items)
    print("floor %d: walkable areas = %d (should be 1)" % (floor, comps))
    data = {
        "floor": floor,
        "status": "Floor plan, ready for blockout. Meters, x east, y north, origin = south-west corner of the real footprint. 3 m module; halls 6 m, store rows 12 m deep. Off-grid on purpose: the 45-degree south-west diagonal hall, the south area outline and the garden pit's curve.",
        "grid_m": 3,
        "polygons": [dict(id=i, label=l, points=v[1], kind=k) for i, l, v, k in items if v[0] == "poly"],
        "boxes": [dict(id=i, label=l, x0=v[1][0], x1=v[1][1], y0=v[1][2], y1=v[1][3], kind=k) for i, l, v, k in items if v[0] == "box"],
        "openings": [dict(id=i, label=l, x=x, y=y) for i, l, x, y in doors],
    }
    with open(os.path.join(HERE, "floor%d_plan.json" % floor), "w") as fh:
        json.dump(data, fh, indent=1)
    render(floor, items, doors)


if __name__ == "__main__":
    for n in (1, 2, 3):
        build(n)
