#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
PHẦN MỀM TÁCH TỔ TUẦN TRA - KẾ HOẠCH TUẦN CSGT (MẪU 03/TT)
Chạy 100% OFFLINE trên máy tính, KHÔNG CẦN INTERNET, KHÔNG CẦN CÀI THÊM THƯ VIỆN NGOÀI.
"""

import sys
import os
import re
import json
import zlib
import zipfile
import datetime
import unicodedata

DEFAULT_OFFICERS = [
    "Võ Hoàng Tuấn",
    "Nguyễn Thị Ửng",
    "Lý Thị Hồng Lài",
    "Lý Trường Giang",
    "Nguyễn Vũ Cường",
    "Nguyễn Văn Nhiệm",
    "Phạm Lê Duy",
    "Lê Hà Phương",
    "Võ Văn Việt",
    "Hà Trung Nhu",
    "La Thanh Tâm",
    "Nguyễn Văn Tân",
    "Huỳnh Tuấn Kiệt"
]

# Danh sách các tổ được tách ca.
# - officers: cán bộ thuộc tổ
# - export_tag: mã tổ trong tên file Word xuất ra
TEAMS = {
    "TV": {
        "label": "Tổ Trà Vinh",
        "short_label": "Tổ TV",
        "export_tag": "TỔ TPTV",
        "officers": DEFAULT_OFFICERS,
    },
    "CT": {
        "label": "Tổ Châu Thành",
        "short_label": "Tổ CT",
        "export_tag": "TỔ CHÂU THÀNH",
        "officers": [
            "Mai Ngọc Hà",
            "Nguyễn Hoàng Tuấn",
            "Võ Công Sơn",
            "Huỳnh Văn Trung",
            "Phạm Thanh Bình",
        ],
    },
}
DEFAULT_TEAM = "TV"


def normalize_team_key(value):
    if not value:
        return None
    v = str(value).strip().upper()
    aliases = {
        "TV": "TV", "TRA VINH": "TV", "TRÀ VINH": "TV", "TRAVINH": "TV",
        "CT": "CT", "CHAU THANH": "CT", "CHÂU THÀNH": "CT", "CHAUTHANH": "CT",
        "ALL": "ALL", "BOTH": "ALL", "CA 2": "ALL", "CẢ 2": "ALL", "CA2": "ALL",
    }
    return aliases.get(v)


def _officer_regex(off):
    words = off.split()
    pattern = r'(?:(?<!\w)|(?<=Đ/c))\s*' + r'\s*'.join(re.escape(w) for w in words) + r'(?!\w)'
    if off == "Võ Hoàng Tuấn":
        pattern = r'(?:(?<!\w)|(?<=Đ/c))\s*(?:Võ|Vơ)\s*Hoàng\s*Tuấn(?!\w)'
    return pattern


def match_officers_in_text(text, roster):
    return [off for off in roster if re.search(_officer_regex(off), text, re.IGNORECASE)]


def match_officers_for_team(text, team_key):
    """Tim can bo thuoc to `team_key` co trong noi dung cot 2.
    Neu mot ten nam o nhieu to (vd: Nguyen Hoang Tuan): ten trung chi duoc tinh cho to `team_key`
    khi to do khong co can bo rieng nao khac trong ca va to kia cung khong co can bo rieng trong ca."""
    team_roster = TEAMS[team_key]["officers"]
    other_roster = []
    for k, v in TEAMS.items():
        if k != team_key:
            other_roster.extend(v["officers"])

    team_set = set(team_roster)
    other_set = set(other_roster)
    team_only = [o for o in team_roster if o not in other_set]
    shared = [o for o in team_roster if o in other_set]
    other_only = [o for o in other_roster if o not in team_set]

    matched_team_only = match_officers_in_text(text, team_only)
    matched_shared = match_officers_in_text(text, shared)
    matched_other_only = match_officers_in_text(text, other_only)

    if matched_team_only:
        included = set(matched_team_only) | set(matched_shared)
        return [o for o in team_roster if o in included]
    if matched_shared and not matched_other_only:
        return [o for o in team_roster if o in set(matched_shared)]
    return []


DAYS_INFO = [
    ("Thứ hai", "28/9/2026"),
    ("Thứ ba", "29/9/2026"),
    ("Thứ tư", "30/9/2026"),
    ("Thứ năm", "01/10/2026"),
    ("Thứ sáu", "02/10/2026"),
    ("Thứ bảy", "03/10/2026"),
    ("Chủ nhật", "04/10/2026")
]

def decompress_stream(data):
    try:
        return zlib.decompress(data)
    except Exception:
        try:
            return zlib.decompress(data, -15)
        except Exception:
            return data

def parse_tounicode(cmap_data):
    mapping = {}
    bfchar_blocks = re.findall(r'(\d+)\s+beginbfchar\s+(.*?)\s+endbfchar', cmap_data, re.DOTALL)
    for count, block in bfchar_blocks:
        for line in block.strip().splitlines():
            line = line.strip()
            if not line: continue
            parts = re.findall(r'<([0-9a-fA-F]+)>', line)
            if len(parts) == 2:
                try:
                    mapping[int(parts[0], 16)] = bytes.fromhex(parts[1]).decode('utf-16-be')
                except Exception: pass

    bfrange_blocks = re.findall(r'(\d+)\s+beginbfrange\s+(.*?)\s+endbfrange', cmap_data, re.DOTALL)
    for count, block in bfrange_blocks:
        for line in block.strip().splitlines():
            line = line.strip()
            if not line: continue
            m1 = re.match(r'<([0-9a-fA-F]+)>\s+<([0-9a-fA-F]+)>\s+<([0-9a-fA-F]+)>', line)
            if m1:
                start_code = int(m1.group(1), 16)
                end_code = int(m1.group(2), 16)
                dst_start_code = int(m1.group(3), 16)
                for code in range(start_code, end_code + 1):
                    offset = code - start_code
                    dst_code = dst_start_code + offset
                    dst_hex = f"{dst_code:04x}"
                    if len(dst_hex) % 2 != 0: dst_hex = '0' + dst_hex
                    try: mapping[code] = bytes.fromhex(dst_hex).decode('utf-16-be')
                    except Exception: pass
            else:
                m2 = re.match(r'<([0-9a-fA-F]+)>\s+<([0-9a-fA-F]+)>\s+\[(.*?)\]', line)
                if m2:
                    start_code = int(m2.group(1), 16)
                    end_code = int(m2.group(2), 16)
                    dst_hexes = re.findall(r'<([0-9a-fA-F]+)>', m2.group(3))
                    for i, dst_hex in enumerate(dst_hexes):
                        code = start_code + i
                        try: mapping[code] = bytes.fromhex(dst_hex).decode('utf-16-be')
                        except Exception: pass
    return mapping


def _pdf_unescape_literal(raw):
    """Giải mã chuỗi literal (...) của PDF (kể cả \\( \\) \\\\ \\ddd) thành bytes."""
    assert raw.startswith('(') and raw.endswith(')')
    s = raw[1:-1]
    out = bytearray()
    i = 0
    n = len(s)
    esc = {'n': 10, 'r': 13, 't': 9, 'b': 8, 'f': 12, '(': 40, ')': 41, '\\': 92}
    while i < n:
        ch = s[i]
        if ch == '\\' and i + 1 < n:
            nx = s[i + 1]
            if nx in '01234567':
                j = i + 1
                oct_s = ''
                while j < n and len(oct_s) < 3 and s[j] in '01234567':
                    oct_s += s[j]
                    j += 1
                out.append(int(oct_s, 8) & 0xFF)
                i = j
                continue
            if nx in esc:
                out.append(esc[nx])
                i += 2
                continue
            if nx in '\r\n':
                i += 2
                if nx == '\r' and i < n and s[i] == '\n':
                    i += 1
                continue
            out.append(ord(nx) & 0xFF)
            i += 2
            continue
        out.extend(ch.encode('latin1', errors='ignore'))
        i += 1
    return bytes(out)


def _tokenize_pdf_block(block):
    """Tách token trong block BT..ET: ('str', raw), ('num', float), ('op', name), ('[', None), (']', None)."""
    toks = []
    i = 0
    n = len(block)
    while i < n:
        c = block[i]
        if c == '<':
            if block.startswith('<<', i):
                i += 2
                toks.append(('op', '<<'))
                continue
            j = block.find('>', i + 1)
            if j < 0:
                break
            toks.append(('str', block[i:j + 1]))
            i = j + 1
        elif c == '(':
            depth = 1
            j = i + 1
            while j < n:
                cj = block[j]
                if cj == '\\' and j + 1 < n:
                    j += 2
                    continue
                if cj == '(':
                    depth += 1
                elif cj == ')':
                    depth -= 1
                    if depth == 0:
                        break
                j += 1
            toks.append(('str', block[i:j + 1]))
            i = j + 1
        elif c == '[':
            toks.append(('[', None))
            i += 1
        elif c == ']':
            toks.append((']', None))
            i += 1
        elif c == '/':
            j = i + 1
            while j < n and (block[j].isalnum() or block[j] in ('_', '-')):
                j += 1
            toks.append(('name', block[i:j]))
            i = j
        elif c in '+-.0123456789':
            j = i + 1
            while j < n and block[j] in '+-.0123456789':
                j += 1
            try:
                toks.append(('num', float(block[i:j])))
            except ValueError:
                pass
            i = j
        elif c.isalpha() or c in '*\'"':
            j = i + 1
            while j < n and (block[j].isalnum() or block[j] in '*\'"'):
                j += 1
            toks.append(('op', block[i:j]))
            i = j
        else:
            i += 1
    return toks


def decode_item(item, font_info):
    if not font_info:
        if item.startswith('(') and item.endswith(')'):
            try: return _pdf_unescape_literal(item).decode('cp1252', errors='replace')
            except Exception: return ""
        return ""
    subtype = font_info.get('subtype', '')
    cmap = font_info.get('cmap', {})
    if subtype == 'Type0':
        if item.startswith('<') and item.endswith('>'):
            hex_str = item[1:-1].strip()
            res = []
            for i in range(0, len(hex_str), 4):
                code = int(hex_str[i:i+4], 16)
                res.append(cmap.get(code, ""))
            return ''.join(res)
        elif item.startswith('(') and item.endswith(')'):
            raw_bytes = _pdf_unescape_literal(item)
            res = []
            for i in range(0, len(raw_bytes), 2):
                if i + 1 < len(raw_bytes):
                    code = (raw_bytes[i] << 8) | raw_bytes[i+1]
                    res.append(cmap.get(code, ""))
            return ''.join(res)
    else:
        if item.startswith('(') and item.endswith(')'):
            try: return _pdf_unescape_literal(item).decode('cp1252')
            except Exception: return ''
        elif item.startswith('<') and item.endswith('>'):
            hex_str = item[1:-1].strip()
            res = []
            for i in range(0, len(hex_str), 2):
                code = int(hex_str[i:i+2], 16)
                res.append(chr(code))
            return ''.join(res)
    return ""

def decode_glyphs(item, font_info):
    """Tra ve danh sach (char, width/1000) cho mot chuoi trong TJ/Tj de tinh be rong van ban."""
    if not font_info:
        if item.startswith('(') and item.endswith(')'):
            try: content = _pdf_unescape_literal(item).decode('cp1252')
            except Exception: content = ''
            return [(c, 500) for c in content]
        return []
    subtype = font_info.get('subtype', '')
    cmap = font_info.get('cmap', {})
    widths = font_info.get('widths', {})
    default_w = font_info.get('default_w', 500)
    out = []
    if subtype == 'Type0':
        if item.startswith('<') and item.endswith('>'):
            hex_str = item[1:-1].strip()
            for i in range(0, len(hex_str), 4):
                if i + 4 > len(hex_str): break
                code = int(hex_str[i:i+4], 16)
                ch = cmap.get(code, '')
                w = widths.get(code, default_w)
                for c in (ch or ' '):
                    out.append((c, w))
        elif item.startswith('(') and item.endswith(')'):
            raw_bytes = _pdf_unescape_literal(item)
            for i in range(0, len(raw_bytes), 2):
                if i + 1 < len(raw_bytes):
                    code = (raw_bytes[i] << 8) | raw_bytes[i+1]
                    ch = cmap.get(code, '')
                    w = widths.get(code, default_w)
                    for c in (ch or ' '):
                        out.append((c, w))
    else:
        if item.startswith('(') and item.endswith(')'):
            raw_bytes = _pdf_unescape_literal(item)
            for code in raw_bytes:
                try: c = bytes([code]).decode('cp1252')
                except Exception: c = chr(code)
                out.append((c, widths.get(code, default_w)))
        elif item.startswith('<') and item.endswith('>'):
            hex_str = item[1:-1].strip()
            for i in range(0, len(hex_str), 2):
                code = int(hex_str[i:i+2], 16)
                out.append((chr(code), widths.get(code, default_w)))
    return out

def parse_pdf_elements(pdf_path):
    with open(pdf_path, 'rb') as f:
        raw_pdf = f.read()

    objects = {}
    obj_pattern = re.compile(rb'(\d+)\s+(\d+)\s+obj\s*(.*?)\s*endobj', re.DOTALL)
    for m in obj_pattern.finditer(raw_pdf):
        objects[int(m.group(1))] = m.group(3)

    cmaps = {}
    for obj_id, body in objects.items():
        if b'stream' in body:
            sm = re.search(rb'stream\r?\n(.*?)\r?\nendstream', body, re.DOTALL)
            if sm:
                stream_data = decompress_stream(sm.group(1))
                try:
                    text = stream_data.decode('latin1')
                    if 'beginbfchar' in text or 'beginbfrange' in text:
                        cmaps[obj_id] = parse_tounicode(text)
                except Exception: pass

    def _obj_body(ref_num):
        return objects.get(ref_num, b'')

    def _parse_simple_widths(body):
        wmap = {}
        first_m = re.search(rb'/FirstChar\s+(\d+)', body)
        wref_m = re.search(rb'/Widths\s+(\d+)\s+\d+\s+R', body)
        if wref_m:
            wbody = _obj_body(int(wref_m.group(1)))
            nums = [int(x) for x in re.findall(rb'-?\d+', wbody)]
            start = int(first_m.group(1)) if first_m else 0
            for i, w in enumerate(nums):
                wmap[start + i] = w
        return wmap

    def _parse_cid_widths(body):
        wmap = {}
        dw = 1000
        dw_m = re.search(rb'/DW\s+(\d+)', body)
        if dw_m: dw = int(dw_m.group(1))
        wref_m = re.search(rb'/W\s+(\d+)\s+\d+\s+R', body)
        wbody = _obj_body(int(wref_m.group(1))) if wref_m else b''
        if not wbody:
            wm = re.search(rb'/W\s*\[(.*?)\]', body, re.DOTALL)
            if wm: wbody = wm.group(1)
        txt = wbody.decode('latin1', errors='ignore')
        for m1 in re.finditer(r'(\d+)\s*\[([^\]]*)\]', txt):
            c0 = int(m1.group(1))
            for i, w in enumerate(re.findall(r'-?\d+', m1.group(2))):
                wmap[c0 + i] = int(w)
        stripped = re.sub(r'\d+\s*\[[^\]]*\]', ' ', txt)
        for m2 in re.finditer(r'(\d+)\s+(\d+)\s+(\d+)', stripped):
            c0, c1, w = int(m2.group(1)), int(m2.group(2)), int(m2.group(3))
            for c in range(c0, min(c1, c0 + 5000) + 1):
                wmap[c] = w
        return wmap, dw

    font_objs = {}
    for obj_id, body in objects.items():
        if b'/Type /Font' in body or b'/Type/Font' in body:
            subtype_m = re.search(rb'/Subtype\s*/([A-Za-z0-9]+)', body)
            subtype = subtype_m.group(1).decode('latin1') if subtype_m else ""
            tu_m = re.search(rb'/ToUnicode\s+(\d+)\s+\d+\s+R', body)
            cmap = {}
            if tu_m: cmap = cmaps.get(int(tu_m.group(1)), {})
            widths = {}
            default_w = 500
            if subtype == 'Type0':
                desc_m = re.search(rb'/DescendantFonts\s*\[?\s*(\d+)\s+\d+\s+R', body)
                if desc_m:
                    desc_body = _obj_body(int(desc_m.group(1)))
                    arr_m = re.search(rb'^\s*\[\s*(\d+)\s+\d+\s+R', desc_body)
                    if arr_m:
                        desc_body = _obj_body(int(arr_m.group(1)))
                    widths, default_w = _parse_cid_widths(desc_body)
                else:
                    default_w = 1000
            else:
                widths = _parse_simple_widths(body)
                default_w = 500
            font_objs[obj_id] = {'subtype': subtype, 'cmap': cmap, 'widths': widths, 'default_w': default_w}

    def find_pages(obj_id):
        body = objects.get(obj_id, b'')
        if b'/Type /Pages' in body or b'/Type/Pages' in body:
            kids_m = re.search(rb'/Kids\s*\[(.*?)\]', body, re.DOTALL)
            if kids_m:
                kids = [int(x) for x in re.findall(rb'(\d+)\s+\d+\s+R', kids_m.group(1))]
                res = []
                for k in kids: res.extend(find_pages(k))
                return res
        elif b'/Type /Page' in body or b'/Type/Page' in body:
            return [obj_id]
        return []

    cat_m = re.search(rb'/Root\s+(\d+)\s+\d+\s+R', raw_pdf)
    root_id = int(cat_m.group(1)) if cat_m else 1
    root_body = objects.get(root_id, b'')
    pages_root_m = re.search(rb'/Pages\s+(\d+)\s+\d+\s+R', root_body)
    pages_root_id = int(pages_root_m.group(1)) if pages_root_m else 2
    ordered_page_ids = find_pages(pages_root_id)

    def get_col(x):
        if x < 100: return 1
        if x < 230: return 2
        if x < 330: return 3
        if x < 475: return 4
        if x < 610: return 5
        return 6

    flattened = []
    for p_idx, pid in enumerate(ordered_page_ids):
        p_num = p_idx + 1
        body = objects.get(pid, b'')
        res_body = body
        res_m = re.search(rb'/Resources\s+(\d+)\s+\d+\s+R', body)
        if res_m: res_body = objects.get(int(res_m.group(1)), b'')

        font_map = {}
        font_dict_m = re.search(rb'/Font\s*<<([^>]+)>>', res_body)
        if font_dict_m:
            for f_match in re.finditer(rb'/([A-Za-z0-9_\-]+)\s+(\d+)\s+\d+\s+R', font_dict_m.group(1)):
                fname = f_match.group(1).decode('latin1')
                fobj = int(f_match.group(2))
                font_map[fname] = font_objs.get(fobj, {})

        contents_ids = []
        contents_m = re.search(rb'/Contents\s+(\d+)\s+\d+\s+R', body)
        contents_arr = re.search(rb'/Contents\s*\[(.*?)\]', body, re.DOTALL)
        if contents_m: contents_ids.append(int(contents_m.group(1)))
        elif contents_arr: contents_ids.extend([int(x) for x in re.findall(rb'(\d+)\s+\d+\s+R', contents_arr.group(1))])

        content_data = b''
        for cid in contents_ids:
            cbody = objects.get(cid, b'')
            sm = re.search(rb'stream\r?\n(.*?)\r?\nendstream', cbody, re.DOTALL)
            if sm: content_data += decompress_stream(sm.group(1)) + b'\n'

        text_content = content_data.decode('latin1', errors='ignore')
        page_elems = []
        q_stack = []
        tc_state = 0.0

        in_bt = False
        font_info = {}
        font_size = 0.0
        x = 0.0
        y = 0.0
        char_space = 0.0
        text_parts = []
        total_w = 0.0
        n_glyphs = 0
        stack = []

        def _add_glyphs(glyphs):
            nonlocal total_w, n_glyphs
            text_parts.append(''.join(g[0] for g in glyphs))
            total_w += sum(g[1] for g in glyphs) * font_size / 1000.0
            n_glyphs += len(glyphs)

        def _flush_bt():
            nonlocal text_parts, total_w, n_glyphs, stack
            total_w += char_space * n_glyphs
            raw_t = unicodedata.normalize('NFC', ''.join(text_parts))
            if raw_t.strip():
                lead = len(raw_t) - len(raw_t.lstrip(' '))
                ex = x + lead * char_space if lead else x
                page_elems.append({'x': ex, 'y': y, 'x2': x + total_w, 'page': p_num,
                                   'text': raw_t, 'col': get_col(ex), 'size': font_size})
            elif raw_t:
                page_elems.append({'x': x, 'y': y, 'x2': x + total_w, 'page': p_num, 'text': ' ', 'col': get_col(x), 'size': font_size, 'is_space': True})
            text_parts = []
            total_w = 0.0
            n_glyphs = 0
            stack = []

        for kind, val in _tokenize_pdf_block(text_content):
            if kind == '[':
                stack.append('[')
            elif kind == ']':
                arr = []
                while stack and stack[-1] != '[':
                    arr.append(stack.pop())
                if stack:
                    stack.pop()
                arr.reverse()
                stack.append(arr)
            elif kind == 'str':
                stack.append(('str', val))
            elif kind == 'name':
                stack.append(val)
            elif kind == 'num':
                stack.append(val)
            elif kind == 'op':
                if val == 'q':
                    q_stack.append(tc_state)
                elif val == 'Q':
                    if q_stack:
                        tc_state = q_stack.pop()
                elif val == 'BT':
                    in_bt = True
                    char_space = tc_state
                    text_parts = []
                    total_w = 0.0
                    n_glyphs = 0
                    stack = []
                elif val == 'ET':
                    if in_bt:
                        _flush_bt()
                    in_bt = False
                elif not in_bt:
                    if val == 'Tc' and stack:
                        try:
                            tc_state = float(stack[-1])
                            char_space = tc_state
                        except Exception:
                            pass
                elif val == 'Tf':
                    if len(stack) >= 2:
                        fname = stack[-2]
                        if isinstance(fname, str):
                            font_info = font_map.get(fname[1:], {})
                        try:
                            font_size = float(stack[-1])
                        except Exception:
                            pass
                elif val == 'Tm':
                    if len(stack) >= 6:
                        try:
                            x = float(stack[-2])
                            y = float(stack[-1])
                        except Exception:
                            pass
                elif val == 'Tc':
                    if stack:
                        try:
                            char_space = float(stack[-1])
                            tc_state = char_space
                        except Exception:
                            pass
                elif val == 'TJ':
                    if stack and isinstance(stack[-1], list):
                        for it in stack[-1]:
                            if isinstance(it, tuple) and it[0] == 'str':
                                _add_glyphs(decode_glyphs(it[1], font_info))
                            elif isinstance(it, float):
                                total_w -= it * font_size / 1000.0
                elif val in ('Tj', "'", '"'):
                    if stack and isinstance(stack[-1], tuple) and stack[-1][0] == 'str':
                        _add_glyphs(decode_glyphs(stack[-1][1], font_info))
                stack = []

        if in_bt:
            _flush_bt()

        page_elems.sort(key=lambda el: (-el['y'], el['x']))
        flattened.extend(page_elems)

    return flattened

def _is_sup_element(el):
    sz = el.get('size') or 0
    return 0 < sz <= 8.5

def _join_line_runs(runs):
    """Ghép các mảnh chữ theo thứ tự x; số chỉ số trên (+NNN) dán liền vào số đứng trước.
    Chữ do PDF tách rời: chỉ chèn dấu cách khi khoảng hở x đủ lớn (>= 1.2pt) hoặc mảnh đã có sẵn dấu cách."""
    runs = sorted(runs, key=lambda r: r.get('x', 0))
    txt = ''
    prev = None
    for r in runs:
        t = r.get('text', '')
        if r.get('is_space'):
            if txt and not txt.endswith(' '):
                txt += ' '
            prev = r
            continue
        if r.get('_sup'):
            sup_t = re.sub(r'\s+', '', t)
            if prev is None:
                txt = sup_t
            else:
                txt = txt.rstrip(' ') + sup_t
        elif prev is None:
            txt = t
        elif prev.get('is_space'):
            txt += t
        elif prev.get('_sup'):
            first = t[:1]
            txt += (' ' if first and first.isalpha() else '') + t
        elif t[:1] == ' ' or prev.get('text', '')[-1:] == ' ':
            txt += t
        else:
            gap = r.get('x', 0) - prev.get('x2', prev.get('x', 0))
            # Khoảng hở >= 1.2pt coi như có dấu cách (cỡ chữ 11pt: dấu cách ~2.75pt; chữ dính nhau <= 0.4pt)
            if gap >= 1.2:
                txt += ' ' + t
            else:
                txt += t
        prev = r
    return re.sub(r'[ \t]+', ' ', txt).strip()

def _build_lines_from_elements(elements, y_tol=2.0):
    """Trả về danh sách dòng theo trang: [{'page': p, 'y': y, 'runs': [...]}] (mỗi dòng y giảm dần)."""
    by_page = {}
    for el in elements:
        by_page.setdefault(el.get('page', 0), []).append(el)
    all_lines = []
    for pnum in sorted(by_page):
        page_elems = by_page[pnum]
        base = [e for e in page_elems if not _is_sup_element(e)]
        sups = [e for e in page_elems if _is_sup_element(e)]
        base.sort(key=lambda e: (-e['y'], e['x']))
        lines = []
        for e in base:
            if lines and abs(lines[-1]['y'] - e['y']) <= y_tol:
                lines[-1]['runs'].append(e)
            else:
                lines.append({'y': e['y'], 'page': pnum, 'runs': [e]})
        for sp in sups:
            cands = [l for l in lines if 1.2 <= sp['y'] - l['y'] <= 6.0]
            if cands:
                tgt = min(cands, key=lambda l: abs(sp['y'] - l['y'] - 4.0))
                tgt['runs'].append(dict(sp, _sup=True))
            else:
                lines.append({'y': sp['y'], 'page': pnum, 'runs': [dict(sp, _sup=True)]})
        lines.sort(key=lambda l: -l['y'])
        all_lines.extend(lines)
    return all_lines

def group_elements_to_lines(elements):
    """Ghép các mảnh text trên cùng một trang thành dòng theo toạ độ y (gắn số chỉ số trên vào dòng nền)."""
    return [_join_line_runs(l['runs']) for l in _build_lines_from_elements(elements)]

def group_elements_to_rows(elements, y_tol=2.0, seg_gap=30.0):
    """Ghép theo hàng ngang trên toàn trang (dùng cho trang 1 và trang cuối).
    Trả về [{'page','y','segments':[...],'text':...}] — các đoạn cách nhau khoảng trắng rất lớn được tách riêng."""
    rows = []
    for l in _build_lines_from_elements(elements, y_tol=y_tol):
        runs = sorted(l['runs'], key=lambda r: r.get('x', 0))
        segments = []
        seg_xs = []
        cur = []
        prev = None
        for r in runs:
            if prev is not None and not r.get('_sup') and not prev.get('_sup'):
                gap = r.get('x', 0) - prev.get('x2', prev.get('x', 0))
                if gap >= seg_gap:
                    sg = _join_line_runs(cur)
                    if sg.strip():
                        segments.append(sg.strip()); seg_xs.append(cur[0].get('x', 0))
                    cur = []
            cur.append(r)
            prev = r
        if cur:
            sg = _join_line_runs(cur)
            if sg.strip():
                segments.append(sg.strip()); seg_xs.append(cur[0].get('x', 0))
        if segments:
            rows.append({'page': l['page'], 'y': l['y'], 'segments': segments, 'seg_xs': seg_xs, 'text': ' '.join(segments)})
    return rows

def split_glued_vietnamese_words(text):
    if not text: return ""
    t = text

    replacements = [
        (r'Cácbiểumẫutheothôngtư', r'Các biểu mẫu theo Thông tư '),
        (r'CácbiểumẫutheoNghịđịnh', r'Các biểu mẫu theo Nghị định '),
        (r'Cácbiểumẫu', r'Các biểu mẫu '),
        (r'biểumẫutheothôngtư', r'biểu mẫu theo Thông tư '),
        (r'biểumẫutheoNghịđịnh', r'biểu mẫu theo Nghị định '),
        (r'biểumẫu', r'biểu mẫu '),
        (r'theothôngtư', r'theo Thông tư '),
        (r'theoNghịđịnh', r'theo Nghị định '),
        (r'thôngtư(\d+)', r'Thông tư \1'),
        (r'Nghịđịnh(\d+)', r'Nghị định \1'),
        (r'BCAngày', r'BCA ngày '),
        (r'CPngày', r'CP ngày '),
        (r'vềĐTGLTNGT', r'về ĐTGQTNGT'),
        (r'vềĐTGQTNGT', r'về ĐTGQTNGT'),
        (r'củaChínhphủ', r'của Chính phủ'),
        (r'Chínhphủ', r'Chính phủ'),
        (r'c��aChính', r'của Chính'),
        (r'sửađổi,bổsung', r'sửa đổi, bổ sung'),
        (r'sửađổi,bổ', r'sửa đổi, bổ '),
        (r'bổsung', r'bổ sung'),
        (r'Va\s*ly\s*KNHT', r'Va ly KNHT'),
        (r'Motorolaseri', r'Motorola seri: '),
        (r'Motorolasêri', r'Motorola seri: '),
        (r'Audaxseri', r'Audax seri: '),
        (r'Audaxsêri', r'Audax seri: '),
        (r'Lifelocseri', r'Lifeloc seri: '),
        (r'ProdigyII', r'Prodigy II'),
        (r'Prodigy2S', r'Prodigy 2S'),
        (r'PRODIGY2S', r'PRODIGY 2S'),
        (r'PRODIGYII', r'PRODIGY II'),
        (r'Máyđonồngđộcồn', r'Máy đo nồng độ cồn '),
        (r'đonồngđộcồn', r'đo nồng độ cồn '),
        (r'nồngđộcồn', r'nồng độ cồn'),
        (r'súngbắnđạncaosu', r'súng bắn đạn cao su '),
        (r'súngbắnđạncao', r'súng bắn đạn cao '),
        (r'súngbắnđạn', r'súng bắn đạn '),
        (r'bắnđạncaosu', r'bắn đạn cao su '),
        (r'bắnđạncao', r'bắn đạn cao '),
        (r'đạncaosu', r'đạn cao su'),
        (r'khóasố8', r'khóa số 8'),
        (r'khóasố', r'khóa số '),
        (r'khóa8', r'khóa số 8'),
        (r'Gậychỉhuygiaothông', r'Gậy chỉ huy giao thông'),
        (r'Gậychỉhuy', r'Gậy chỉ huy '),
        (r'chỉhuygiaothông', r'chỉ huy giao thông'),
        (r'giaothông', r'giao thông'),
        (r'cọctiêuhìnhchópnón', r'cọc tiêu hình chóp nón'),
        (r'cọctiêu', r'cọc tiêu '),
        (r'hìnhchópnón', r'hình chóp nón'),
        (r'đènchiếusáng', r'đèn chiếu sáng'),
        (r'chiếusáng', r'chiếu sáng'),
        (r'điềukiệncầnthiết', r'điều kiện cần thiết '),
        (r'điềukiện', r'điều kiện '),
        (r'cầnthiếtkhác', r'cần thiết khác '),
        (r'theoquyđịnh', r'theo quy định'),
        (r'quyđịnh', r'quy định'),
        (r'Cânkiểmtratảitrọng', r'Cân kiểm tra tải trọng '),
        (r'kiểmtratảitrọng', r'kiểm tra tải trọng '),
        (r'tảitrọng', r'tải trọng'),
        (r'Máyđotốcđộ', r'Máy đo tốc độ '),
        (r'đotốcđộ', r'đo tốc độ '),
        (r'SpeedLidar', r'Speed Lidar '),
        (r'Máycamera', r'Máy camera '),
        (r'Thẻnhớ', r'Thẻ nhớ '),
        (r'Thẻnhớngoài', r'Thẻ nhớ ngoài '),
        (r'MáyquaySony', r'Máy quay Sony '),
        (r'Máyquay', r'Máy quay '),
        (r'Tuầntra,kiểmsoátcơđộng', r'Tuần tra, kiểm soát cơ động'),
        (r'Tuầntra,kiểmsoát', r'Tuần tra, kiểm soát '),
        (r'kiểmsoátcơđộng', r'kiểm soát cơ động'),
        (r'cơđộng', r'cơ động'),
        (r'Kiểmsoáttại01điểm', r'Kiểm soát tại 01 điểm '),
        (r'Kiểmsoáttạimộtđiểm', r'Kiểm soát tại một điểm '),
        (r'trênđườnggiaothông', r'trên đường giao thông'),
        (r'đườnggiaothông', r'đường giao thông'),
        (r'Đốitượngkiểmsoát,xửlý', r'Đối tượng kiểm soát, xử lý'),
        (r'Đốitượngcầntậptrung', r'Đối tượng cần tập trung '),
        (r'Đốitượng', r'Đối tượng '),
        (r'kiểmsoát,xửlý', r'kiểm soát, xử lý'),
        (r'Người\s*tham\s*gia\s*giao\s*thông\s*đường\s*bộ', r'Người tham gia giao thông đường bộ'),
        (r'Ngườivàphươngtiện', r'Người và phương tiện '),
        (r'Hànhviviphạmkiểmsoát,xửlýtheochuyênđềgồm', r'Hành vi vi phạm kiểm soát, xử lý theo chuyên đề gồm:'),
        (r'Hànhviviphạmkiểmsoát,xửlý', r'Hành vi vi phạm kiểm soát, xử lý'),
        (r'Hànhviviphạm', r'Hành vi vi phạm '),
        (r'theochuyênđềgồm', r'theo chuyên đề gồm: '),
        (r'Chuyênđềxeba,bốnbánh', r'Chuyên đề xe ba, bốn bánh '),
        (r'tựsảnxuất,lắpráp', r'tự sản xuất, lắp ráp '),
        (r'xemôtô,xegắnmáy', r'xe mô tô, xe gắn máy '),
        (r'xekinhdoanhvậntải', r'xe kinh doanh vận tải'),
        (r'kinhdoanhvậntải', r'kinh doanh vận tải'),
        (r'Láixekinhdoanhvậntải', r'Lái xe kinh doanh vận tải '),
        (r'Chuyênđềhọcsinh', r'Chuyên đề học sinh'),
        (r'Chuyênđềchởhàngquátảitrọng,quákhổgiớihạn', r'Chuyên đề chở hàng quá tải trọng, quá khổ giới hạn'),
        (r'Chuyênđềnồngđộcồn', r'Chuyên đề nồng độ cồn'),
        (r'chuyểnhướngkhôngquansát', r'chuyển hướng không quan sát'),
        (r'đikhôngđúngphầnđường', r'đi không đúng phần đường'),
        (r'viphạmtốcđộ', r'vi phạm tốc độ'),
        (r'Phòngchốngđuaxetráiphép', r'Phòng chống đua xe trái phép'),
        (r'đuaxetráiphép', r'đua xe trái phép'),
        (r'Tuyêntruyền,điềutra,giảiquyếttainạngiaothông', r'Tuyên truyền, điều tra, giải quyết tai nạn giao thông'),
        (r'Tuyêntruyền,điềutra', r'Tuyên truyền, điều tra'),
        (r'giảiquyếttainạngiaothông', r'giải quyết tai nạn giao thông'),
        (r'độngkết\s*hợp', r'động kết hợp'),
        (r'độngkết', r'động kết '),
        (r'kếthợpvới', r'kết hợp với '),
        (r'kếthợp', r'kết hợp '),
        (r'hợpvới', r'hợp với '),
        (r'tạimộtđiểm', r'tại một điểm '),
        (r'mộtđiểm', r'một điểm '),
        (r'trênđườnggiaothông', r'trên đường giao thông'),
        (r'trênđường', r'trên đường '),
        (r'đườnggiaothông', r'đường giao thông'),
        (r'giaothông', r'giao thông'),
        (r'VĩnhLong', r'Vĩnh Long'),
        (r'TràVinh', r'Trà Vinh'),
        (r'NguyệtHóa', r'Nguyệt Hóa'),
        (r'HoàThuận', r'Hoà Thuận'),
        (r'LongĐức', r'Long Đức'),
        (r'1\.Tuầntra', r'1. Tuần tra'),
        (r'1\.\s*Tuầntra', r'1. Tuần tra'),
        (r'2\.Kiểmsoát', r'2. Kiểm soát'),
        (r'2\.\s*Kiểmsoát', r'2. Kiểm soát'),
        (r'-Tuyến:QL', r'- Tuyến: QL'),
        (r'-Tuyến:', r'- Tuyến: '),
        (r'-Thời gian:', r'- Thời gian: '),
        (r'-Thờigian:', r'- Thời gian: '),
        (r'-Hành vi', r'- Hành vi'),
        (r'xử lýtheo', r'xử lý theo'),
        (r'xửlýtheo', r'xử lý theo'),
        (r'chuyên đề gồm:\s*:', r'chuyên đề gồm:'),
        (r'chuyên đề gồm: :', r'chuyên đề gồm:'),
        (r'Viphạmnồng độ cồn', r'Vi phạm nồng độ cồn'),
        (r'\(1\)\s*Viphạm', r'(1) Vi phạm '),
        (r'\(1\)\s*Vi\s*phạm\s*nồng\s*độ\s*cồn\s*,\s*matúy', r'(1) Vi phạm nồng độ cồn, ma túy'),
        (r',matúy', r', ma túy'),
        (r'máykèotheoxekhác', r'máy kéo theo xe khác'),
        (r'máykèotheo', r'máy kéo theo '),
        (r'kèotheoxekhác', r'kéo theo xe khác'),
        (r',vậtkhác', r', vật khác'),
        (r'\(3\)\s*Chuyênđề', r'(3) Chuyên đề '),
        (r'\(4\)\s*Chuyênđề', r'(4) Chuyên đề '),
        (r'\(5\)\s*Viphạm', r'(5) Vi phạm '),
        (r'\(5\)\s*Vi\s*phạm', r'(5) Vi phạm '),
        (r'-Phương tiện', r'- Phương tiện'),
        (r'-Phươngtiện', r'- Phương tiện'),
        (r'-Vũkhí', r'- Vũ khí'),
        (r'-Vũ khí,công', r'- Vũ khí, công'),
        (r'23\/12\/2021của', r'23/12/2021 của'),
        (r'-Các biểu mẫu', r'- Các biểu mẫu'),
        (r'-Cácbiểumẫu', r'- Các biểu mẫu'),
        (r'HoàngTuấn', r'Hoàng Tuấn'),
        (r'VõHoàng', r'Võ Hoàng'),
        (r'ThạchSô', r'Thạch Sô'),
        (r'RanThi', r'Ran Thi'),
        (r'ThịỬng', r'Thị Ửng'),
        (r'HồngLài', r'Hồng Lài'),
        (r'MinhThắng', r'Minh Thắng'),
        (r'VũCường', r'Vũ Cường'),
        (r'VănNhiệm', r'Văn Nhiệm'),
        (r'LêDuy', r'Lê Duy'),
        (r'HàPhương', r'Hà Phương'),
        (r'VănViệt', r'Văn Việt'),
        (r'TrungNhu', r'Trung Nhu'),
        (r'ThanhTruyền', r'Thanh Truyền'),
        (r'theokhoản1Điều19', r'theo khoản 1 Điều 19 '),
        (r'Thôngtư73\/2024\/TT-BCAngày15\/11\/2024', r'Thông tư 73/2024/TT-BCA ngày 15/11/2024'),
    ]

    for pat, rep in replacements:
        t = re.sub(pat, rep, t, flags=re.IGNORECASE)

    t = re.sub(r'[ \t]+', ' ', t)
    return t.strip()

def is_header_line(l):
    if not l: return False
    l = l.strip()

    # 1. Starts with * or number like 1., 2., 3., etc.
    if re.match(r'^(\*|\d+\.)', l, re.IGNORECASE):
        if re.search(r'Tuần\s*tra|Kiểm\s*soát|cơ\s*động|công\s*khai|hoá\s*trang|hóa\s*trang|kết\s*hợp|PC02|CAX|Phối\s*hợp|64A1|64A|84E', l, re.IGNORECASE) or l.endswith(':'):
            return True

    # 2. Headings with or without asterisk / number
    if re.match(r'^\*?\s*Tuần\s*tra,\s*kiểm\s*soát', l, re.IGNORECASE):
        return True

    if re.match(r'^\*?\s*Kiểm\s*soát\s*tại\s*một\s*điểm\s*trên\s*đường\s*giao\s*thông', l, re.IGNORECASE):
        return True

    if re.match(r'^\*?\s*(?:kết\s*hợp\s*với|hợp\s*với)\s*(?:hoá\s*trang|hóa\s*trang|kiểm\s*soát)', l, re.IGNORECASE):
        return True

    if re.match(r'^hợp\s*với\s*kiểm\s*soát\s*tại\s*một\s*điểm', l, re.IGNORECASE) or re.match(r'^trên\s*đường\s*giao\s*thông:?$', l, re.IGNORECASE):
        return True

    if re.match(r'^-?\s*Hành\s*vi\s*vi\s*phạm.*gồm:?$', l, re.IGNORECASE):
        return True

    return False

# Dòng cán bộ trong cột 2 đôi khi bị PDF cắt thành nhiều mảnh rời: '1.' | 'Đ/c' | 'Tên'.
# Mỗi mảnh thành một dòng riêng nên chỉ mảnh chứa "Đ/c" được in đậm, tên bị mất đậm.
_ROLE_ONLY_RE = re.compile(r'^(?:Tổ\s+)?(?:trưởng|viên|phó)$', re.IGNORECASE)
_OFFICER_FRAG_RE = re.compile(r'^(?:\d+|\.|Đ\s*/\s*c|\d+\s*\.|\d+\s*\.\s*Đ\s*/\s*c|\.\s*Đ\s*/\s*c)$')
_OFFICER_FULL_RE = re.compile(r'^\d+\s*\.\s*Đ\s*/\s*c\s+\S', re.IGNORECASE)


def _merge_officer_fragments(lines):
    """Ghép các mảnh '1.' | '.' | 'Đ/c' rồi gắn tên đi ngay sau thành một dòng cán bộ."""
    out = []
    i = 0
    while i < len(lines):
        l = lines[i].strip()
        # 'Tổ' + 'trưởng' bị tách rời
        if l == 'Tổ' and i + 1 < len(lines) and re.fullmatch(r'trưởng|viên|phó', lines[i + 1].strip(), re.IGNORECASE):
            out.append('Tổ ' + lines[i + 1].strip())
            i += 2
            continue
        # Gom các mảnh số thứ tự / "Đ/c" đứng liền nhau
        if _OFFICER_FRAG_RE.match(l):
            parts = [l]
            i += 1
            while i < len(lines) and _OFFICER_FRAG_RE.match(lines[i].strip()) and len(parts) < 3:
                parts.append(lines[i].strip())
                i += 1
            head = ' '.join(parts).replace(' .', '.')
            head = re.sub(r'^(\d+)\s*\.?\s*(Đ\s*/\s*c)?$', lambda m: (m.group(1) + '. ' if m.group(1) else '') + ('Đ/c' if m.group(2) else ''), head).strip()
            # Gắn tên đi ngay sau, trừ khi đó là dòng vai trò
            if i < len(lines) and not _ROLE_ONLY_RE.match(lines[i].strip()):
                out.append(f"{head} {lines[i].strip()}".strip())
                i += 1
            else:
                out.append(head)
            continue
        out.append(l)
        i += 1
    return out


_ENTRY_PREFIX_RE = re.compile(r'^\s*(?:\.\s*)*(?:(?:\d+\s*\.\s*)+)?(?:\.\s*)*(?:Đ\s*/\s*c|Đ\s*/|/c|Đc|Đ)?\s*(.*)$', re.I)
_ENTRY_NUM_RE = re.compile(r'^\s*(?:\.\s*)*(?:\d+\s*\.\s*)+', re.I)
_ENTRY_START_RE = re.compile(r'^\s*(?:\.\s*)*(?:\d+\s*\.\s*)*(?:\.\s*)*(?:Đ\s*/\s*c|Đ\s*/|/c|Đc)\b', re.I)
_TO_HEADER_RE = re.compile(r'^T[ổôo]\s*\d*$', re.I)
_EMBED_ENTRY_RE = re.compile(
    r'(?<=\S)\s*(?:\.\s*)?\s+(?=(?:\d+\s*\.\s*)+(?:Đ\s*/\s*c|Đ\s*/|/c|Đc)\b)'
    r'|(?<=[A-Za-zÀ-ỹĐ])\s+\.\s*(?=\d+\s*\.\s*(?:Đ\s*/|/c|Đc))',
    re.I,
)
_DC_TAIL_RE = re.compile(r'(?:Đ\s*/?|Đc)\s*$', re.I)
_ROLE_TEXT_RE = re.compile(
    r'(?:(?:^|\s)T\s*[ổôo]\s*)?(?:t\s*r\s*ư\s*ở\s*n\s*g?|r\s*ư\s*ở\s*n\s*g?|v\s*i\s*ê\s*n?|p\s*h\s*ó)\s*\.?\s*$',
    re.I,
)


def _join_dc_fragments(lines):
    """Gộp mảnh 'Đ' + '/c' hoặc 'Đ/c' + '/c' hoặc 'Đ/' + 'c Tên' bị PDF cắt rời."""
    out = []
    for raw in lines:
        l = raw.strip()
        if not l:
            continue
        if out and re.search(r'Đ\s*/?\s*$', out[-1]) and re.match(r'^(?:/\s*c|/\s*)', l, re.I):
            tail = re.sub(r'^(?:/\s*c|/\s*)\s*', '', l, flags=re.I).strip()
            prev = re.sub(r'(?:Đ\s*/?|Đc)\s*$', '', out[-1]).strip()
            out[-1] = (prev + ' Đ/c ' + tail).strip()
            continue
        if out and re.search(r'Đ\s*/?\s*$', out[-1]) and re.match(r'^c(?:\s|$)', l, re.I) and not re.match(r'^(?:h|ông|ông\s)', l):
            tail = l[1:].strip()
            prev = re.sub(r'(?:Đ\s*/?|Đc)\s*$', '', out[-1]).strip()
            out[-1] = (prev + ' Đ/c ' + tail).strip()
            continue
        if l.lower() == 'c' and out and re.search(r'Đ\s*/?\s*$', out[-1]):
            out[-1] = out[-1] + 'c'
            continue
        out.append(l)
    return out


def _fix_entry_numbers(lines):
    """S��a số thứ tự bị lặp/dính dấu: '1. 1. Đ/c ...' -> '1. Đ/c ...', '. 2. Đ/c ...' -> '2. Đ/c ...'."""
    out = []
    for raw in lines:
        l = raw.strip()
        if not l:
            continue
        l = re.sub(r'^\.\s*(?=\d+\s*\.)', '', l)
        while True:
            m = re.match(r'^(\d+)\s*\.\s*(?:\.\s*)*(?=\d+\s*\.)', l)
            if not m:
                break
            l = l[m.end():]
        l = re.sub(r'^(\d+)\s*\.\s*\.\s*', r'\1. ', l)
        out.append(l)
    return out


def _split_embedded_entries(lines):
    """Tách dòng chứa cán bộ kế tiếp dính liền: '... Tổ trưởng . 2. Đ/c ...'."""
    seq = []
    for l in lines:
        l = l.strip()
        if not l:
            continue
        for p in _EMBED_ENTRY_RE.split(l):
            p = p.strip()
            if p:
                seq.append(p)
    return _fix_entry_numbers(seq)


def _is_role_fragment(p):
    s = re.sub(r'\s+', '', p.strip().lower())
    if re.fullmatch(r'(?:t[ổôo]|tô)?(?:trưởn|rưởn|trưởng|rưởng|tưởn|tưởng|viê|viên|v|iên|en|n|g|ng|t)', s):
        return True
    return s in ('tổ', 'tô', 'to', 't', 'phó')


def _role_from_text(txt):
    s = re.sub(r'[\s.]+', '', (txt or '').lower())
    s = re.sub(r'^(?:t[ổôo]|tô)', '', s)
    if s.startswith('phó'):
        return 'Tổ phó'
    if 'ưở' in s or s.startswith(('tr', 'r')):
        return 'Tổ trưởng'
    if 'viê' in s or 'iên' in s or s in ('v', 'n', 'g', 't', ''):
        return 'Tổ viên'
    return 'Tổ viên'


def _smart_join_name(parts):
    """Ghép các mảnh tên: mảnh bắt đầu bằng chữ in hoa/dấu là từ mới, còn lại là phần bị cắt giữa từ."""
    out = ''
    for p in parts:
        p = p.strip()
        if not p:
            continue
        if not out:
            out = p
            continue
        first = p[0]
        if first.isupper() or 0x0300 <= ord(first) <= 0x036F:
            out += ' ' + p
        else:
            out += p
    return out


def _deglue_words(s):
    """Noi chu bi PDF cat vo bang khoang trang: 'V an Viet' -> 'Van Viet', 'Ph uong' -> 'Phuong'."""
    prev = None
    while prev != s:
        prev = s
        s = re.sub(r'\s+(?=.)', lambda m: '' if (
            (m.string[m.end()].isalpha() and m.string[m.end()].islower())
            or 0x0300 <= ord(m.string[m.end()]) <= 0x036F
        ) else m.group(0), s)
    return s


def _clean_name(s):
    s = re.sub(r'\s+', ' ', (s or '').strip())
    s = re.sub(r'^(?:Đ\s*/\s*c|Đ\s*/|Đc|/c|c)\s+', '', s, flags=re.I)
    s = _deglue_words(s)
    s = re.sub(r'\s+', ' ', s).strip(' .')
    return s


def parse_officer_entries(lines):
    """Tach cot 2 thanh cac can bo: [(ten, chuc_vu)] - giu du moi nguoi trong ca."""
    seq = _split_embedded_entries(_join_dc_fragments(_fix_entry_numbers(lines)))
    if seq and _TO_HEADER_RE.match(seq[0]):
        seq = seq[1:]
    entries = []
    cur = None
    for l in seq:
        if _ENTRY_START_RE.match(l) or _ENTRY_NUM_RE.match(l):
            if cur is not None:
                entries.append(cur)
            rest = _ENTRY_NUM_RE.sub('', l, count=1).strip()
            if rest.startswith('.'):
                rest = rest.lstrip('. ').strip()
            mp = _ENTRY_PREFIX_RE.match(rest)
            if mp:
                rest = mp.group(1).strip()
            cur = [rest] if rest else []
            continue
        if cur is None:
            cur = []
        cur.append(l)
    if cur is not None:
        entries.append(cur)

    out = []
    for parts in entries:
        parts = [p.strip() for p in parts if p.strip()]
        if not parts:
            continue
        full = _smart_join_name(parts)
        role = ''
        role_tokens = []
        while True:
            m = _ROLE_TEXT_RE.search(full)
            if not m:
                break
            role_tokens.insert(0, m.group(0))
            full = full[:m.start()].strip()
        while full:
            last_word = full.rsplit(' ', 1)[-1]
            if _is_role_fragment(last_word) and len(full.split()) > 1:
                role_tokens.insert(0, last_word)
                full = full.rsplit(' ', 1)[0].strip()
                continue
            break
        role = _role_from_text(role_tokens[0]) if role_tokens else 'Tổ viên'
        name = _clean_name(full)
        if not name or re.fullmatch(r'[\d.]+', name):
            continue
        out.append((name, role))
    return out


def _name_key(s):
    s = s.lower()
    s = s.replace('vơ', 'võ').replace('lư thị', 'lý thị')
    return re.sub(r'[^a-zà-ỹ]', '', s)


def _name_key_ascii(s):
    s = unicodedata.normalize('NFD', _name_key(s).replace('đ', 'd'))
    s = ''.join(c for c in s if not unicodedata.combining(c))
    return re.sub(r'[^a-z]', '', s)


def _name_similarity(a, b):
    if a == b:
        return 1.0
    if not a or not b:
        return 0.0
    prev = list(range(len(b) + 1))
    for i, ca in enumerate(a, start=1):
        cur = [i] + [0] * len(b)
        for j, cb in enumerate(b, start=1):
            cur[j] = min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (0 if ca == cb else 1))
        prev = cur
    return 1 - prev[-1] / max(len(a), len(b))


def match_name_to_roster(name, roster):
    """Doi chieu ten can bo voi danh sach to: tra ve ten chuan neu khop, nguoc lai None."""
    if not name:
        return None
    key = _name_key(name)
    akey = _name_key_ascii(name)
    for off in roster:
        if key == _name_key(off) or (len(akey) >= 8 and akey == _name_key_ascii(off)):
            return off
    best = None
    for off in roster:
        if len(off.split()) != len(name.split()):
            continue
        r = _name_similarity(key, _name_key(off))
        if r >= 0.87 and (best is None or r > best[0]):
            best = (r, off)
    if best:
        return best[1]
    for off in roster:
        ok = _name_key(off)
        if len(ok) - len(key) <= 2 and len(key) >= 8 and ok.startswith(key):
            return off
    ms = match_officers_in_text(name, roster)
    if len(ms) == 1:
        return ms[0]
    return None


def render_col2_entries(col2_lines, roster, to_name):
    """Danh so lai toan bo can bo trong ca (ke ca ngoai danh sach to), tra ve (lines, names) hoac None."""
    entries = parse_officer_entries(col2_lines)
    known = list(roster)
    for t in TEAMS.values():
        for o in t['officers']:
            if o not in known:
                known.append(o)
    kept = []
    seen = set()
    for name, role in entries:
        if not name:
            continue
        std = match_name_to_roster(name, known)
        final = std or name
        key = _name_key(final)
        if key in seen:
            continue
        seen.add(key)
        kept.append((final, role))
    if not kept:
        return None
    lines = [to_name]
    for idx, (name, role) in enumerate(kept, start=1):
        lines.append(f"{idx}. Đ/c {name}")
        lines.append(role)
    return lines, [name for name, _ in kept]


def clean_cell_lines(lines):
    if not lines: return []
    # Tiêu đề "Tổ 20" đôi khi bị cắt thành dòng "Tổ 2" + dòng "0"
    lines = list(lines)
    for k in range(len(lines) - 1):
        if re.fullmatch(r'Tổ\s*\d', lines[k].strip()) and re.fullmatch(r'\d', lines[k + 1].strip()):
            lines[k] = lines[k].strip() + lines[k + 1].strip()
            lines[k + 1] = ''
    raw = '\n'.join(lines)

    # Fix and unify all combined headings FIRST (including all variants with colons, newlines, duplicate bullets)
    comb_pattern = r'(?:\*|\b1\.)?\s*Tuần\s*tra,\s*kiểm\s*soát\s*cơ\s*động:?\s*(?:\r?\n|\s)*(?:kết\s*hợp\s*với|hợp\s*với):?\s*(?:\r?\n|\s)*(?:\*|\b2\.)?\s*[Kk]iểm\s*soát\s*tại\s*(?:một|01)\s*điểm\s*(?:\r?\n|\s)*trên\s*đường\s*giao\s*thông:?'
    raw = re.sub(comb_pattern, '* Tuần tra, kiểm soát cơ động kết hợp với kiểm soát tại một điểm trên đường giao thông:', raw, flags=re.IGNORECASE)

    raw = re.sub(r'\*?\s*Tuần\s*tra,\s*kiểm\s*soát\s*công\s*khai:?\s*(?:\r?\n|\s)*(?:kết\s*hợp\s*với|hợp\s*với):?\s*(?:\r?\n|\s)*\*?\s*(?:hoá|hóa)\s*trang:?', '* Tuần tra, kiểm soát công khai kết hợp với hoá trang:', raw, flags=re.IGNORECASE)

    # Separate multiple headers or sub-items onto new lines
    raw = re.sub(r'([^\n])\s*(\*\s*Tuần tra|\b1\.\s*Tuần tra|\b2\.\s*Kiểm soát|\*\s*Kiểm soát)', '\\1\n\\2', raw, flags=re.IGNORECASE)
    raw = re.sub(r'([^\n])\s*(-\s*Tuyến:|-\s*Thời gian:|-\s*Đối tượng:|-\s*Nhiệm vụ:)', '\\1\n\\2', raw, flags=re.IGNORECASE)

    # Re-verify combined heading after line separation
    raw = re.sub(comb_pattern, '* Tuần tra, kiểm soát cơ động kết hợp với kiểm soát tại một điểm trên đường giao thông:', raw, flags=re.IGNORECASE)
    raw = re.sub(r'\*?\s*Tuần\s*tra,\s*kiểm\s*soát\s*công\s*khai:?\s*(?:\r?\n|\s)*(?:kết\s*hợp\s*với|hợp\s*với):?\s*(?:\r?\n|\s)*\*?\s*(?:hoá|hóa)\s*trang:?', '* Tuần tra, kiểm soát công khai kết hợp với hoá trang:', raw, flags=re.IGNORECASE)


    clean = []
    lines_arr = raw.splitlines()
    for i, l in enumerate(lines_arr):
        l = l.strip()
        if not l: continue

        # Merge split combined heading lines if any were separated across lines
        if clean and re.search(r'Tuần\s*tra,\s*kiểm\s*soát\s*cơ\s*động.*kết\s*hợp\s*với:?$', clean[-1], re.IGNORECASE) and re.match(r'^\*?\s*Kiểm\s*soát\s*tại\s*một\s*điểm\s*trên\s*đường\s*giao\s*thông', l, re.IGNORECASE):
            clean[-1] = '* Tuần tra, kiểm soát cơ động kết hợp với kiểm soát tại một điểm trên đường giao thông:'
            continue

        if clean and re.search(r'Tuần\s*tra,\s*kiểm\s*soát\s*công\s*khai.*kết\s*hợp\s*với:?$', clean[-1], re.IGNORECASE) and re.match(r'^\*?\s*(?:hoá|hóa)\s*trang:?', l, re.IGNORECASE):
            clean[-1] = '* Tuần tra, kiểm soát công khai kết hợp với hoá trang:'
            continue

        l = l.replace(r'\(', '(').replace(r'\)', ')').replace(r'\\', '')
        l = l.replace('Vơ Hoàng Tuấn', 'Võ Hoàng Tuấn')
        l = l.replace('Pḥng', 'Phòng')
        l = l.replace('Chìóýn đề', 'Chuyên đề')
        l = l.replace('Chuyên đề l ái', 'Chuyên đề lái')
        l = l.replace('nồn g độ', 'nồng độ')
        l = l.replace('tỉnhVĩnh', 'tỉnh Vĩnh')
        l = l.replace('Tổ 1 7', 'Tổ 17')
        l = re.sub(r'\bTổ\s+(\d)\s+(\d)\b', r'Tổ \1\2', l)
        l = re.sub(r'\b(\d{2})\s+([A-Z]\d?)\b', r'\1\2', l)
        l = re.sub(r'(\d+)\s+h(\d+)', r'\1h\2', l, flags=re.IGNORECASE)
        l = l.replace('họp với', 'hợp với')

        # Repair split words
        l = re.sub(r'\bTu\s+ần\b', 'Tuần', l, flags=re.IGNORECASE)
        l = re.sub(r'\*\s*Tu\s+ần\b', '* Tuần', l, flags=re.IGNORECASE)
        l = re.sub(r'\bki\s+ểm\b', 'kiểm', l, flags=re.IGNORECASE)
        l = re.sub(r'\bso\s+át\b', 'soát', l, flags=re.IGNORECASE)
        l = re.sub(r'\bc\s+ơ\b', 'cơ', l, flags=re.IGNORECASE)
        l = re.sub(r'\bđ\s+ộng\b', 'động', l, flags=re.IGNORECASE)
        l = re.sub(r'\bk\s+ết\b', 'kết', l, flags=re.IGNORECASE)
        l = re.sub(r'\bh\s+ợp\b', 'hợp', l, flags=re.IGNORECASE)
        l = re.sub(r'\bt\s+ại\b', 'tại', l, flags=re.IGNORECASE)
        l = re.sub(r'\bđ\s+iểm\b', 'điểm', l, flags=re.IGNORECASE)
        l = re.sub(r'\bđ\s+ường\b', 'đường', l, flags=re.IGNORECASE)
        l = re.sub(r'\bth\s+ông\b', 'thông', l, flags=re.IGNORECASE)
        l = re.sub(r'\bph\s+ương\b', 'phương', l, flags=re.IGNORECASE)
        l = re.sub(r'\bti\s+ện\b', 'tiện', l, flags=re.IGNORECASE)
        l = re.sub(r'\bchuy\s+ên\b', 'chuyên', l, flags=re.IGNORECASE)
        l = re.sub(r'\bđ\s+ề\b', 'đề', l, flags=re.IGNORECASE)
        l = re.sub(r'\bh\s+ành\b', 'hành', l, flags=re.IGNORECASE)
        l = re.sub(r'\bvi\s+ph\s+ạm\b', 'vi phạm', l, flags=re.IGNORECASE)
        l = re.sub(r'\bđ\s+ối\b', 'đối', l, flags=re.IGNORECASE)
        l = re.sub(r'\bt\s+ượng\b', 'tượng', l, flags=re.IGNORECASE)
        l = split_glued_vietnamese_words(l)
        l = re.sub(r'Đ\s*/\s*c\s*', 'Đ/c ', l)
        l = re.sub(r'(\d{2}h\d{2})\s*-\s*(\d{2}h\d{2})', r'\1 - \2', l)
        l = re.sub(r'(\d{2}h\d{2})-(\d{2}h\d{2})', r'\1 - \2', l)
        clean.append(l)

    return _merge_officer_fragments(clean)

def escape_xml(unsafe):
    if not unsafe: return ''
    return str(unsafe).replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;').replace('"', '&quot;').replace("'", '&apos;')

def make_rPr_xml(font="Times New Roman", bold=False, italic=False, sz=20, vert_align=None):
    parts = [f'<w:rFonts w:ascii="{font}" w:hAnsi="{font}" w:cs="{font}"/>']
    if bold: parts.append('<w:b/><w:bCs/>')
    if italic: parts.append('<w:i/><w:iCs/>')
    parts.append(f'<w:sz w:val="{sz}"/><w:szCs w:val="{sz}"/>')
    if vert_align: parts.append(f'<w:vertAlign w:val="{vert_align}"/>')
    return f'<w:rPr>{"".join(parts)}</w:rPr>'

make_rPr = make_rPr_xml

def make_pPr_xml(align="left", space_after=40, space_before=0, line_spacing=240):
    # ST_Jc (ISO/IEC 29500-1 §17.18.44) chỉ nhận start/center/end/both/...; "justify" là giá trị
    # KHÔNG hợp lệ (Word sẽ báo "Word experienced an error trying to open the file").
    if align == "justify": align = "both"
    parts = [f'<w:spacing w:before="{space_before}" w:after="{space_after}" w:line="{line_spacing}" w:lineRule="auto"/>']
    if align != "left": parts.append(f'<w:jc w:val="{align}"/>')
    return f'<w:pPr>{"".join(parts)}</w:pPr>'

make_pPr = make_pPr_xml

def make_tcPr_xml(width_dxa, v_merge=None, grid_span=None, shading=None, v_align="top", borders=True):
    parts = [f'<w:tcW w:w="{width_dxa}" w:type="dxa"/>']
    if grid_span and grid_span > 1: parts.append(f'<w:gridSpan w:val="{grid_span}"/>')
    if v_merge == "restart": parts.append('<w:vMerge w:val="restart"/>')
    elif v_merge == "continue": parts.append('<w:vMerge/>')
    if borders:
        parts.append('''<w:tcBorders>
            <w:top w:val="single" w:sz="4" w:space="0" w:color="000000"/>
            <w:left w:val="single" w:sz="4" w:space="0" w:color="000000"/>
            <w:bottom w:val="single" w:sz="4" w:space="0" w:color="000000"/>
            <w:right w:val="single" w:sz="4" w:space="0" w:color="000000"/>
        </w:tcBorders>''')
    if shading: parts.append(f'<w:shd w:val="clear" w:fill="{shading}"/>')
    parts.append('''<w:tcMar>
        <w:top w:w="40" w:type="dxa"/>
        <w:left w:w="80" w:type="dxa"/>
        <w:bottom w:w="40" w:type="dxa"/>
        <w:right w:w="80" w:type="dxa"/>
    </w:tcMar>''')
    if v_align: parts.append(f'<w:vAlign w:val="{v_align}"/>')
    return f'<w:tcPr>{"".join(parts)}</w:tcPr>'

make_tcPr = make_tcPr_xml

def make_r(text, bold=False, italic=False, size=24, font="Times New Roman", vert_align=None):
    rPr = make_rPr_xml(font=font, bold=bold, italic=italic, sz=size, vert_align=vert_align)
    space_attr = ' xml:space="preserve"' if (text.startswith(' ') or text.endswith(' ')) else ''
    return f'<w:r>{rPr}<w:t{space_attr}>{escape_xml(text)}</w:t></w:r>'

def make_p(runs_xml, align="left", space_after=40, space_before=0, line_spacing=240):
    pPr = make_pPr_xml(align=align, space_after=space_after, space_before=space_before, line_spacing=line_spacing)
    return f'<w:p>{pPr}{runs_xml}</w:p>'

def format_docx_chainage_runs(text, is_bold, font_size):
    pattern = re.compile(r'(Km\s+\d+|\d+)(\+\d+)', re.IGNORECASE)
    pos = 0
    runs_xml = ''
    for match in pattern.finditer(text):
        start, end = match.span()
        if start > pos:
            rPr = make_rPr_xml("Times New Roman", is_bold, False, font_size)
            runs_xml += f'<w:r>{rPr}<w:t xml:space="preserve">{escape_xml(text[pos:start])}</w:t></w:r>'
        km_part = match.group(1)
        plus_part = match.group(2)
        km_rPr = make_rPr_xml("Times New Roman", is_bold, False, font_size)
        plus_rPr = make_rPr_xml("Times New Roman", is_bold, False, font_size - 4, "superscript")
        runs_xml += f'<w:r>{km_rPr}<w:t xml:space="preserve">{escape_xml(km_part)}</w:t></w:r>'
        runs_xml += f'<w:r>{plus_rPr}<w:t xml:space="preserve">{escape_xml(plus_part)}</w:t></w:r>'
        pos = end
    if pos < len(text):
        rPr = make_rPr_xml("Times New Roman", is_bold, False, font_size)
        runs_xml += f'<w:r>{rPr}<w:t xml:space="preserve">{escape_xml(text[pos:])}</w:t></w:r>'
    return runs_xml or f'<w:r>{make_rPr_xml("Times New Roman", is_bold, False, font_size)}<w:t xml:space="preserve">{escape_xml(text)}</w:t></w:r>'

def get_week_number(date_obj):
    if not date_obj: date_obj = datetime.date.today()
    return date_obj.isocalendar()[1]

def get_week_number_from_doc(doc_meta, elements):
    # 1. Check title e.g. "KẾ HOẠCH CÔNG TÁC TUẦN 41"
    if doc_meta and doc_meta.get('title'):
        m = re.search(r'TUẦN(?:\s+THỨ|\s+SỐ)?\s*(\d+)', doc_meta['title'], re.IGNORECASE)
        if m: return int(m.group(1))

    # 2. Check text on page 1
    p1_elems = [e for e in elements if e.get('page') == 1]
    p1_text = ' '.join(e.get('text', '') for e in p1_elems)
    m = re.search(r'TUẦN(?:\s+THỨ|\s+SỐ)?\s*(\d+)', p1_text, re.IGNORECASE)
    if m: return int(m.group(1))

    # 3. Check start date
    if doc_meta and doc_meta.get('start_date'):
        return get_week_number(doc_meta['start_date'])

    return get_week_number(datetime.date.today())

def get_export_file_name(doc_meta, elements, team_key=DEFAULT_TEAM):
    week_num = get_week_number_from_doc(doc_meta, elements)
    team = TEAMS.get(team_key, TEAMS[DEFAULT_TEAM])
    return f"KH TTKS {team['export_tag']}-{week_num}"

def fix_split_to_headers(elements):
    """Một số PDF cắt chữ "Tổ <số>" thành nhiều mảnh (vd: 'T' + 'ổ 11', 'Tổ' + '1' + '2').
    Gộp lại để mọi ca đều được nhận diện là một tổ riêng, tránh ca sau bị nuốt vào ca trước."""
    if not elements:
        return elements

    def is_to_line(t):
        tt = re.sub(r'\s+', ' ', t.strip())
        if re.match(r'^Tổ\s*\d+$', tt, re.IGNORECASE):
            return True
        return bool(re.match(r'^Tổ$', tt, re.IGNORECASE) or re.match(r'^ổ\s*\d+$', tt, re.IGNORECASE))

    out = [dict(el) for el in elements]
    i = 0
    while i < len(out):
        e = out[i]
        txt = e['text'].strip()
        if e.get('col') == 2 and (txt in ('T', 'Tổ', 'TỔ') or re.fullmatch(r'T\s*[ổỔ]', txt)):
            j = i + 1
            frag = []
            while j < len(out) and out[j]['page'] == e['page'] and out[j].get('col') == 2 \
                    and abs(out[j]['y'] - e['y']) < 4 and len(frag) < 3:
                ft = out[j]['text'].strip()
                # Mảnh rời có thể là 'ổ', 'ổ 11', '20', '1', '9', '.'
                if not re.match(r'^(?:[ổỔ]\s*\d{0,3}|\d{1,3}|\.)$', ft):
                    break
                frag.append(j)
                j += 1
            if frag:
                merged = ''.join([txt] + [out[k]['text'].strip() for k in frag])
                if is_to_line(merged):
                    e['text'] = re.sub(r'\s+', ' ', merged)
                    for k in reversed(frag):
                        del out[k]
        i += 1
    return out


def _clean_meta_text(t):
    t = re.sub(r'\s+', ' ', t or '').strip()
    t = t.replace('\\', '')
    t = split_glued_vietnamese_words(t)
    t = t.replace('Pḥng', 'Phòng').replace('Pḥng', 'Phòng')
    t = re.sub(r'\s+([,.;:])', r'\1', t)
    t = re.sub(r'([(\[])\s+', r'\1', t)
    t = re.sub(r'\s+(\))', r')', t)
    return t.strip()

def extract_doc_metadata(elements):
    meta = {
        'agency_dept': '',
        'agency_team': '',
        'header_date': '',
        'title': '',
        'date_range': '',
        'form_code': '',
        'form_note': '',
        'intro_text': '',
        'section2_text': '',
        'signer_doitruong': '',
        'signer_lanhdao': '',
        'signer_doitruong_title': '',
        'signer_lanhdao_title': '',
        'section2_heading': '',
        'noi_nhan': '',
        'start_date': None,
        'end_date': None
    }

    p1_elems = [e for e in elements if e['page'] == 1]
    p1_rows = group_elements_to_rows(p1_elems)
    p1_lines = [r['text'] for r in p1_rows]
    p1_full_text = ' '.join(p1_lines)

    # 0. Mẫu số & Kèm theo Thông tư (lấy nguyên văn từ trang 1)
    form_lines = []
    for r in p1_rows:
        if r['y'] >= 480:
            form_lines.append(r['text'])
    form_text = _clean_meta_text(' '.join(form_lines))
    m = re.search(r'Mẫu số\s*([0-9A-Za-zÀ-ỹ]+(?:\s*/\s*[0-9A-Za-zÀ-ỹ]+)?)', form_text)
    if m:
        meta['form_code'] = re.sub(r'\s*/\s*', '/', m.group(0)).strip()
    m = re.search(r'\((Kèm theo Thông tư.*?)\)\s*$', form_text)
    if m:
        meta['form_note'] = '(' + m.group(1).strip().lstrip('(').rstrip(')') + ')'
    else:
        m = re.search(r'(Kèm theo Thông tư.*)', form_text)
        if m: meta['form_note'] = '(' + m.group(1).strip().lstrip('(').rstrip(')') + ')'

    # 0b. Cơ quan chủ quản / đơn vị (góc trên bên trái trang 1)
    hd_y = None
    for r in p1_rows:
        if re.search(r'ngày\s+\d{1,2}\s+tháng\s+\d{1,2}\s+năm\s+\d{4}', r['text'], re.IGNORECASE):
            hd_y = r['y']; break
    band = [r for r in p1_rows if (hd_y is None or r['y'] > hd_y) and r['y'] < 480]
    band.sort(key=lambda r: -r['y'])
    agency_segs = []
    for r in band:
        for sg, sx in zip(r.get('segments', []), r.get('seg_xs', [])):
            if sx < 330 and not re.search(r'CỘNG\s*HÒA|Độc\s*lập|Mẫu\s*số|Kèm\s*theo', sg, re.IGNORECASE):
                agency_segs.append(sg.strip())
    if len(agency_segs) >= 1:
        meta['agency_dept'] = _clean_meta_text(agency_segs[0])
    if len(agency_segs) >= 2:
        meta['agency_team'] = _clean_meta_text(agency_segs[1])

    # 1. Header Date (trang 1, hàng ngang)
    found_hd = ""
    for line in p1_lines:
        m = re.search(r'([A-Za-zÀ-ỹ\s]+,\s*ngày\s+\d{1,2}\s+tháng\s+\d{1,2}\s+năm\s+\d{4})', line, re.IGNORECASE) or \
            re.search(r'(ngày\s+\d{1,2}\s+tháng\s+\d{1,2}\s+năm\s+\d{4})', line, re.IGNORECASE)
        if m:
            found_hd = m.group(1).strip()
            break
    if found_hd:
        if ',' not in found_hd: found_hd = 'Vĩnh Long, ' + found_hd
        meta['header_date'] = _clean_meta_text(found_hd)

    # 2. Title
    for line in p1_lines:
        m = re.search(r'(KẾ\s+HOẠCH\s+(?:CÔNG\s+TÁC\s+)?TUẦN(?:\s+THỨ|\s+SỐ)?(?:\s+\d+)?)', line, re.IGNORECASE)
        if m:
            meta['title'] = m.group(1).strip().upper()
            break

    # 3. Date Range
    dr_patterns = [
        r'\(?\s*(?:Từ\s+ngày|từ\s+ngày|Từ|từ)\s*(\d{1,2})[\/\.\-](\d{1,2})(?:[\/\.\-](\d{2,4}))?\s*(?:đến\s+ngày|đến|-|–)\s*(\d{1,2})[\/\.\-](\d{1,2})(?:[\/\.\-](\d{2,4}))?\s*\)?',
        r'\((\d{1,2})[\/\.\-](\d{1,2})(?:[\/\.\-](\d{2,4}))?\s*(?:đến|-|–)\s*(\d{1,2})[\/\.\-](\d{1,2})(?:[\/\.\-](\d{2,4}))?\)'
    ]

    def normalize_date_str(s):
        if not s: return ""
        s = re.sub(r'(\d)\s+(\d)', r'\1\2', s)
        s = re.sub(r'(\d)\s+([\/\.\-])', r'\1\2', s)
        s = re.sub(r'([\/\.\-])\s+(\d)', r'\1\2', s)
        s = re.sub(r'\s*([\/\.\-])\s*', r'\1', s)
        return s

    dr_m = None
    for line in p1_lines:
        norm_line = normalize_date_str(line)
        for pat in dr_patterns:
            dr_m = re.search(pat, norm_line, re.IGNORECASE) or re.search(pat, line, re.IGNORECASE)
            if dr_m: break
        if dr_m: break
    if not dr_m:
        norm_p1 = normalize_date_str(p1_full_text)
        for pat in dr_patterns:
            dr_m = re.search(pat, norm_p1, re.IGNORECASE) or re.search(pat, p1_full_text, re.IGNORECASE)
            if dr_m: break

    if dr_m:
        s_d = int(dr_m.group(1)); s_m = int(dr_m.group(2))
        s_y = int(dr_m.group(3)) if dr_m.group(3) else None
        e_d = int(dr_m.group(4)); e_m = int(dr_m.group(5))
        e_y = int(dr_m.group(6)) if dr_m.group(6) else None
        if not e_y and s_y: e_y = s_y
        if not s_y and e_y: s_y = e_y
        if not s_y and not e_y:
            y_m = re.search(r'năm\s+(\d{4})', meta['header_date'], re.IGNORECASE)
            cur_y = int(y_m.group(1)) if y_m else datetime.datetime.now().year
            s_y = cur_y; e_y = cur_y
        if s_y < 100: s_y += 2000
        if e_y < 100: e_y += 2000
        meta['start_date'] = datetime.date(s_y, s_m, s_d)
        meta['end_date'] = datetime.date(e_y, e_m, e_d)
        meta['date_range'] = f"(Từ ngày {s_d:02d}/{s_m:02d}/{s_y} đến ngày {e_d:02d}/{e_m:02d}/{e_y})"

    # 4. Intro paragraph "1. Thực hiện ... như sau:"
    intro_lines = []
    is_intro = False
    for line in p1_lines:
        if re.match(r'^1\.\s*Thực\s*hiện', line.strip(), re.IGNORECASE):
            is_intro = True
        if is_intro:
            intro_lines.append(line.strip())
            if re.search(r'như\s*sau\s*:?', line, re.IGNORECASE):
                is_intro = False
                break
    if intro_lines:
        meta['intro_text'] = _clean_meta_text(' '.join(intro_lines))

    # 5. End page: section 2 + signers
    max_p = max((e['page'] for e in elements), default=1)
    end_elems = [e for e in elements if e['page'] == max_p]
    end_rows = group_elements_to_rows(end_elems)

    sec2 = []
    is_sec2 = False
    for r in end_rows:
        txt = r['text'].strip()
        if re.match(r'^2\.\s*Thực\s*hiện\s*yêu\s*cầu', txt, re.IGNORECASE):
            meta['section2_heading'] = re.sub(r'\s+', ' ', txt)
            is_sec2 = True
            continue
        if is_sec2:
            if re.search(r'Nơi\s*nhận|KT\.\s*TRƯỞNG|TRƯỞNG\s*PHÒNG', txt, re.IGNORECASE):
                is_sec2 = False
                break
            sec2.append(txt)
    if sec2:
        meta['section2_text'] = _clean_meta_text(' '.join(sec2))

    lanhdao_titles, doitruong_titles = [], []
    for r in end_rows:
        segs = r.get('segments', [])
        left = ' '.join(segs[:1]).strip()
        right = ' '.join(segs[1:]).strip()
        if re.search(r'KT\.\s*TRƯỞNG\s*PHÒNG|PHÓ\s*TRƯỞNG\s*PHÒNG|KT\.\s*ĐỘI\s*TRƯỞNG|PHÓ\s*ĐỘI\s*TRƯỞNG', r['text'], re.IGNORECASE):
            if left and re.search(r'TRƯỞNG|PHÒNG|ĐỘI', left, re.IGNORECASE): lanhdao_titles.append(re.sub(r'\s+', ' ', left))
            if right and re.search(r'TRƯỞNG|PHÒNG|ĐỘI', right, re.IGNORECASE): doitruong_titles.append(re.sub(r'\s+', ' ', right))
        mname = re.match(r'^(Thượng tá|Đại tá|Trung tá|Thiếu tá|Thượng úy|Đại úy|Trung úy|Thiếu úy)\s+(.*)$', left)
        if mname:
            meta['signer_lanhdao'] = _clean_meta_text(left)
            if right:
                mr = re.match(r'^(Thượng tá|Đại tá|Trung tá|Thiếu tá|Thượng úy|Đại úy|Trung úy|Thiếu úy)\s+(.*)$', right)
                meta['signer_doitruong'] = _clean_meta_text(right)
    if lanhdao_titles: meta['signer_lanhdao_title'] = '\n'.join(dict.fromkeys(lanhdao_titles))
    if doitruong_titles: meta['signer_doitruong_title'] = '\n'.join(dict.fromkeys(doitruong_titles))

    nn_lines = []
    in_nn = False
    for r in end_rows:
        txt = r['text'].strip()
        if re.match(r'^Nơi\s*nhận\s*:?', txt, re.IGNORECASE):
            in_nn = True
            nn_lines.append('Nơi nhận:')
            continue
        if in_nn and txt:
            nn_lines.append(re.sub(r'\s+', ' ', txt))
    if nn_lines:
        meta['noi_nhan'] = '\n'.join(nn_lines)

    return meta

def format_date_vietnamese(d):
    if not d: return ""
    return f"{d.day:02d}/{d.month:02d}/{d.year}"

# Các mẫu tiêu đề ngày trong cột 1
_DAY_DEFS = [
    ("Thứ hai", (r'thứ\s*hai', r'thứ\s*2')),
    ("Thứ ba", (r'thứ\s*ba', r'thứ\s*3')),
    ("Thứ tư", (r'thứ\s*tư', r'thứ\s*4')),
    ("Thứ năm", (r'thứ\s*năm', r'thứ\s*5')),
    ("Thứ sáu", (r'thứ\s*sáu', r'thứ\s*6')),
    ("Thứ bảy", (r'thứ\s*bảy', r'thứ\s*7')),
    ("Chủ nhật", (r'chủ\s*nhật',)),
]

def _is_to_header_el(e):
    """Mảnh text ở cột 2 (x>=150) bắt đầu bằng 'Tổ' — dùng để nhận diện tiêu đề ca."""
    return (e.get('col') == 2 and (e.get('x') or 0) >= 150 and not e.get('is_space')
            and re.match(r'^\s*T[ổôo]\s*(?:\d+)?\s*$', e.get('text', '')))

def _find_day_elems(elements):
    """Tìm các tiêu đề ngày (Thứ hai..Chủ nhật) và ngày tháng tương ứng ở cột 1.
    Trả về [{'day_index','name','date','page','y','anchor_idx'}] theo đúng thứ tự ngày."""
    out = []
    last_idx = -1
    for day_index, (name, pats) in enumerate(_DAY_DEFS):
        found = None
        for idx in range(last_idx + 1, len(elements)):
            e = elements[idx]
            if not ((e.get('col') == 1) or (e.get('x', 999) < 140)):
                continue
            t = re.sub(r'\s+', ' ', e.get('text', '').strip().lower())
            if any(re.match(p, t) for p in pats):
                found = (idx, e)
                break
        if not found:
            continue
        idx, e = found
        last_idx = idx
        # Ngày tháng: các mảnh ở cột 1 cùng vùng y ngay dưới tiêu đề ngày
        date_str = ''
        cands = []
        for k in range(idx + 1, min(len(elements), idx + 80)):
            se = elements[k]
            if se.get('page') != e.get('page'):
                break
            if (se.get('col') == 1) or (se.get('x', 999) < 140):
                if se.get('y', 0) <= e.get('y', 0) + 1 and se.get('y', 0) >= e.get('y', 0) - 25:
                    cands.append(se)
        cands.sort(key=lambda x: (-x.get('y', 0), x.get('x', 0)))
        joined = ''
        prev = None
        for se in cands:
            tx = se.get('text', '').strip()
            if prev is not None and se.get('y', 0) == prev.get('y', 0):
                gap = se.get('x', 0) - prev.get('x2', prev.get('x', 0))
                joined += tx if gap < 1.0 else ' ' + tx
            else:
                joined += (' ' if joined else '') + tx
            prev = se
        dm = re.search(r'(\d{1,2})\s*/\s*(\d{1,2})\s*/\s*(\d{2,4})', joined)
        if dm:
            yv = int(dm.group(3)); yv = yv + 2000 if yv < 100 else yv
            date_str = f"{int(dm.group(1)):02d}/{int(dm.group(2)):02d}/{yv}"
        out.append({'day_index': day_index, 'name': name, 'date': date_str,
                    'page': e.get('page'), 'y': e.get('y'), 'anchor_idx': idx})
    return out

def _is_to_header_fragment(e):
    if e.get('col') != 2 or (e.get('x') or 0) < 150 or e.get('is_space'):
        return False
    t = (e.get('text') or '').strip()
    return bool(re.match(r'^T[ổôo]\s*\d{0,2}$', t) or re.fullmatch(r'\d{1,2}', t))

def _find_to_starts(elements, start_idx, end_idx):
    """Nhận diện tiêu đề các ca 'Tổ N' trong cột 2: [{'idx','name'}]."""
    cand = []
    for i in range(start_idx, end_idx):
        e = elements[i]
        if _is_to_header_fragment(e):
            cand.append(dict(e, _idx=i))
    lines = _build_lines_from_elements(cand, y_tol=1.5)
    starts = []
    for l in lines:
        txt = _join_line_runs(l['runs'])
        m = re.match(r'^T\s*ổ\s*(\d+)\s*$', txt)
        if not m:
            continue
        idx = min(r['_idx'] for r in l['runs'])
        starts.append({'idx': idx, 'name': f"Tổ {m.group(1)}"})
    starts.sort(key=lambda x: x['idx'])
    return starts

def _clean_shift_lines(lines):
    out = []
    for l in lines:
        l = (l or '').strip()
        if not l:
            continue
        l = l.replace(r'\(', '(').replace(r'\)', ')').replace('\\', '')
        out.append(l)
    return clean_cell_lines(out)

def _extract_shift_slices(elements, day_elems):
    """Cắt các ca trong ngày, trả về list các dict ca thô (đủ 6 cột, chưa lọc theo tổ)."""
    starts = _find_to_starts(elements, day_elems['start_idx'], day_elems['end_idx'])
    shifts = []
    for k, st in enumerate(starts):
        a = st['idx']
        b = starts[k + 1]['idx'] if k + 1 < len(starts) else day_elems['end_idx']
        cols = {1: [], 2: [], 3: [], 4: [], 5: [], 6: []}
        for el in elements[a:b]:
            if el.get('page', 1) >= 2 and el.get('y', 0) > 540 and re.fullmatch(r'\d+', el.get('text', '').strip()):
                # số trang ở cột 4
                if el.get('col') == 4:
                    continue
            if '2. Thực hiện yêu cầu' in el.get('text', ''):
                break
            if el.get('is_space'):
                continue
            cols[el.get('col', 1)].append(el)
        raw = {'to_name': st['name'], 'src_idx': a, 'src_page': elements[a].get('page'), 'src_y': elements[a].get('y'), 'cols': cols}
        shifts.append(raw)
    return shifts

def _shift_entries(raw_shift):
    """Bóc danh sách cán bộ (tên, chức vụ) từ cột 2 của ca."""
    c2_lines = _clean_shift_lines(group_elements_to_lines(raw_shift['cols'][2]))
    entries = parse_officer_entries(c2_lines)
    return c2_lines, entries

def _shift_leader(entries):
    """Người đứng đầu ca: cán bộ có chức vụ Tổ trưởng, nếu không có thì người đầu tiên trong cột 2."""
    if not entries:
        return None
    for name, role in entries:
        if role == 'Tổ trưởng':
            return name
    return entries[0][0]

def _classify_shift_for_team(entries, team_key, roster=None):
    """Phân loại ca theo Tổ trưởng (người đứng đầu ca) — KHÔNG dùng nguyên tắc "hễ có tên trong danh sách là ca của tổ":
      1. Tổ trưởng thuộc danh sách tổ -> ca của tổ đó. (Nếu Tổ trưởng có tên ở nhiều tổ: cảnh báo ca trùng tổ.)
      2. Tổ trưởng không thuộc danh sách tổ nào:
         - Trong ca có cán bộ của tổ -> vẫn giữ ca (không tự ý loại bỏ ca phối hợp/điều động) kèm cảnh báo cần xác nhận.
         - Không có ai của tổ -> không đưa vào tổ.
      3. Tổ trưởng thuộc tổ khác -> ca của tổ khác; nếu trong ca có cán bộ tổ này thì cảnh báo để kiểm tra điều động.
    Trả về (included: bool, warnings: list[str], needs_confirm: bool)."""
    if not entries:
        return False, [], False
    leader = _shift_leader(entries)
    all_rosters = {k: (TEAMS[k]['officers'] if (roster is None or k != team_key) else roster) for k in TEAMS}
    leader_teams = [k for k in TEAMS if match_name_to_roster(leader, all_rosters[k])]
    team_names = [n for n, _ in entries if n != leader and match_name_to_roster(n, all_rosters[team_key])]
    other_team_names = []
    for n, _ in entries:
        if n == leader:
            continue
        if match_name_to_roster(n, all_rosters[team_key]):
            continue
        for ok in TEAMS:
            if ok != team_key and match_name_to_roster(n, all_rosters[ok]):
                other_team_names.append((n, ok))
                break
    warnings = []
    needs_confirm = False
    if team_key in leader_teams:
        if len(leader_teams) > 1:
            warnings.append(f"Ca do '{leader}' dẫn: Tổ trưởng có tên trong danh sách nhiều tổ ({', '.join(leader_teams)}) — ca xuất hiện ở nhiều tổ, cần xác nhận.")
            needs_confirm = True
        if other_team_names:
            warnings.append(f"Ca do '{leader}' dẫn có cán bộ tổ khác đi kèm: " + ', '.join(f"{n} ({TEAMS[ok]['label']})" for n, ok in other_team_names) + " — cần xác nhận ca phối hợp.")
            needs_confirm = True
        return True, warnings, needs_confirm
    if not leader_teams:
        if team_names:
            warnings.append(f"Ca do '{leader}' dẫn (Tổ trưởng không thuộc danh sách tổ) có cán bộ {TEAMS[team_key]['label']} tham gia: {', '.join(team_names)} — tạm giữ ca, cần xác nhận điều động.")
            return True, warnings, True
        return False, [], False
    if team_names:
        warnings.append(f"Ca do '{leader}' dẫn ({'/'.join(TEAMS[k]['label'] for k in leader_teams)}) có cán bộ {TEAMS[team_key]['label']} đi kèm: {', '.join(team_names)} — không đưa vào kế hoạch tổ, cần kiểm tra điều động.")
    return False, warnings, False

def extract_shift_inventory(elements, doc_meta=None):
    """Bóc toàn bộ ca trong KH tổng (không lọc theo tổ) — dùng cho kiểm thử/đối chiếu và cơ chế tự kiểm tra."""
    elements = fix_split_to_headers(elements)
    days = _find_day_elems(elements)
    day_starts = _day_start_indices(elements, days)
    out_days = []
    for i, d in enumerate(days):
        start_idx = day_starts[i]
        if start_idx is None:
            out_days.append({'day': d['name'], 'date': d['date'], 'shifts': []})
            continue
        end_idx = day_starts[i + 1] if (i + 1 < len(days) and day_starts[i + 1] is not None) else len(elements)
        shifts = _extract_shift_slices(elements, {'start_idx': start_idx, 'end_idx': end_idx})
        out_days.append({'day': d['name'], 'date': d['date'], 'shifts': shifts})
    return out_days

def _day_start_indices(elements, days):
    """Xác định chỉ số bắt đầu (phần tử đầu của ca đầu tiên) cho từng ngày:
    ca đầu ngày là ca có tiêu đề 'Tổ N' nằm ngay trên nhãn ngày trên cùng trang (theo thứ tự đọc),
    nếu không có thì là tiêu đề ca đầu tiên sau nhãn ngày."""
    headers = _find_to_starts(elements, 0, len(elements))
    hdr_idx = [h['idx'] for h in headers]
    starts = []
    for d in days:
        anchor = d['anchor_idx']
        page = d['page']
        cand = None
        for h in headers:
            if h['idx'] < anchor and elements[h['idx']].get('page') == page:
                cand = h['idx']
        if cand is None:
            for h in headers:
                if h['idx'] > anchor:
                    cand = h['idx']
                    break
        starts.append(cand)
    return starts

def process_schedule(pdf_path, officers=None, output_docx=None, team=None):
    team_key = normalize_team_key(team) if team else DEFAULT_TEAM
    if team_key is None:
        raise ValueError(f"Khong nhan dien duoc to: {team}")
    if team_key == "ALL":
        results = {}
        for k in TEAMS:
            results[k] = process_schedule(pdf_path, officers=None, output_docx=None, team=k)
        return results
    team_info = TEAMS[team_key]
    if officers is None: officers = team_info['officers']

    print(f"[*] Đang đọc và bóc tách file PDF: {pdf_path}...")
    elements = parse_pdf_elements(pdf_path)
    elements = fix_split_to_headers(elements)

    doc_meta = extract_doc_metadata(elements)
    print(f"[*] Kế hoạch: {doc_meta['title']} {doc_meta['date_range']}")

    days = _find_day_elems(elements)
    # Neo ngày tháng nếu thiếu
    if days and not doc_meta['start_date']:
        for di in days:
            if di['date']:
                d_p, m_p, y_p = map(int, di['date'].split('/'))
                dd = datetime.date(y_p, m_p, d_p)
                doc_meta['start_date'] = dd - datetime.timedelta(days=di['day_index'])
                break
    for di in days:
        if not di['date'] and doc_meta['start_date']:
            di['date'] = format_date_vietnamese(doc_meta['start_date'] + datetime.timedelta(days=di['day_index']))
    if days and days[0]['date']:
        m_d, m_m, m_y = map(int, days[0]['date'].split('/'))
        if not doc_meta['date_range']:
            doc_meta['date_range'] = f"(Từ ngày {days[0]['date']} đến ngày {days[-1]['date']})"
        if not doc_meta['header_date']:
            doc_meta['header_date'] = f"Vĩnh Long, ngày {m_d:02d} tháng {m_m:02d} năm {m_y}"

    warnings = []
    parsed_days = []
    day_starts = _day_start_indices(elements, days)
    for i, d in enumerate(days):
        start_idx = day_starts[i]
        if start_idx is None:
            parsed_days.append({'day': d['name'], 'date': d['date'], 'tv_tos': []})
            continue
        end_idx = day_starts[i + 1] if (i + 1 < len(days) and day_starts[i + 1] is not None) else len(elements)
        day_elems = {'start_idx': start_idx, 'end_idx': end_idx}
        shifts = _extract_shift_slices(elements, day_elems)

        tv_tos = []
        for raw in shifts:
            c2_lines, entries = _shift_entries(raw)
            included, cls_warnings, needs_confirm = _classify_shift_for_team(entries, team_key, officers if officers is not team_info['officers'] else None)
            for w in cls_warnings:
                warnings.append(f"[{d['name']} — {raw['to_name']}] {w}")
            if not included:
                continue
            col2_full = _deglue_words(' '.join(c2_lines))
            matched = match_officers_for_team(col2_full, team_key)
            leader = _shift_leader(entries)
            if leader:
                std_leader = match_name_to_roster(leader, officers)
                if std_leader and std_leader not in matched:
                    matched = [std_leader] + matched
            if not matched:
                matched = [leader] if leader else []
            rendered = render_col2_entries(c2_lines, officers, raw['to_name'])
            filtered_lines, all_names = rendered if rendered else (c2_lines, [])
            shift = {
                'to_name': raw['to_name'],
                'matched_officers': matched,
                'col1_lines': _clean_shift_lines(group_elements_to_lines(raw['cols'][1])),
                'col2_lines': filtered_lines,
                'col3_lines': _clean_shift_lines(group_elements_to_lines(raw['cols'][3])),
                'col4_lines': _clean_shift_lines(group_elements_to_lines(raw['cols'][4])),
                'col5_lines': _clean_shift_lines(group_elements_to_lines(raw['cols'][5])),
                'col6_lines': _clean_shift_lines(group_elements_to_lines(raw['cols'][6])),
                'source': {'page': raw['src_page'], 'y': raw['src_y'], 'to_name': raw['to_name']},
                'needs_confirm': needs_confirm
            }
            tv_tos.append(shift)

        # Đánh số lại ca theo ngày: Tổ 1, Tổ 2...
        for shift_idx, s in enumerate(tv_tos):
            new_to_name = f"Tổ {shift_idx + 1}"
            old_name = s['to_name']
            s['to_name'] = new_to_name
            found_to_header = False
            for l_idx in range(len(s['col2_lines'])):
                l = s['col2_lines'][l_idx].strip()
                if re.match(r'^Tổ\s*\d+', l, re.IGNORECASE) or l.lower() == 'tổ':
                    s['col2_lines'][l_idx] = new_to_name
                    found_to_header = True
                    if l_idx + 1 < len(s['col2_lines']) and s['col2_lines'][l_idx + 1].strip().isdigit():
                        s['col2_lines'].pop(l_idx + 1)
                    break
            if not found_to_header:
                s['col2_lines'].insert(0, new_to_name)

        parsed_days.append({'day': d['name'], 'date': d['date'], 'tv_tos': tv_tos})

    total_shifts = sum(len(d['tv_tos']) for d in parsed_days)
    print(f"[+] Đã tách thành công {total_shifts} ca thuộc {team_info['label']} qua 7 ngày!")
    if warnings:
        print("[!] Cảnh báo phân loại ca:")
        for w in dict.fromkeys(warnings):
            print("    -", w)
    doc_meta['warnings'] = list(dict.fromkeys(warnings))

    export_name = get_export_file_name(doc_meta, elements, team_key)
    if output_docx is None and pdf_path:
        dir_name = os.path.dirname(pdf_path) or "."
        candidate = os.path.join(dir_name, f"{export_name}.docx")
        try:
            with open(candidate, 'a'): pass
            output_docx = candidate
        except Exception:
            output_docx = os.path.join(".", f"{export_name}.docx")

    verification_report = None
    if output_docx:
        export_docx(parsed_days, output_docx, doc_meta)
        print(f"[+] Đã lưu file Word tại: {output_docx}")
        verification_report = verify_exported_docx(output_docx, elements, doc_meta, team_key, officers)
        print(format_verification_report(verification_report))
        if not verification_report['ok']:
            print("[!] CHƯA THỂ XÁC NHẬN XUẤT FILE THÀNH CÔNG HOÀN TOÀN: còn sai lệch giữa file Word vừa xuất và KH tổng chưa được xác nhận.")
        else:
            print("[+] Xác nhận: nội dung file Word vừa xuất khớp KH tổng ở 8 trường đã kiểm tra.")

    process_schedule.last_verification = verification_report
    return parsed_days

def export_docx(parsed_days, output_path, doc_meta=None):
    if doc_meta is None:
        doc_meta = {}
    doc_meta.setdefault('agency_dept', '')
    doc_meta.setdefault('agency_team', '')
    doc_meta.setdefault('header_date', '')
    doc_meta.setdefault('title', '')
    doc_meta.setdefault('date_range', '')
    doc_meta.setdefault('form_code', '')
    doc_meta.setdefault('form_note', '')
    doc_meta.setdefault('intro_text', '')
    doc_meta.setdefault('section2_heading', '')
    doc_meta.setdefault('section2_text', '')
    doc_meta.setdefault('signer_lanhdao', '')
    doc_meta.setdefault('signer_doitruong', '')
    doc_meta.setdefault('signer_lanhdao_title', '')
    doc_meta.setdefault('signer_doitruong_title', '')
    doc_meta.setdefault('noi_nhan', '')

    col_widths = [1300, 2200, 1300, 3600, 2900, 3700]
    table_rows_xml = []

    # Row 1: "Nội dung"
    r1_tcPr = make_tcPr_xml(15000, grid_span=6, shading="D9E1F2", v_align="center", borders=True)
    r1_pPr = make_pPr_xml("center", 0, 0, 240)
    r1_rPr = make_rPr_xml("Times New Roman", True, False, 24)
    table_rows_xml.append(f'<w:tr><w:trPr><w:cantSplit/><w:tblHeader/></w:trPr><w:tc>{r1_tcPr}<w:p>{r1_pPr}<w:r>{r1_rPr}<w:t>Nội dung</w:t></w:r></w:p></w:tc></w:tr>')

    # Row 2: Headers
    headers = [
        "Ngày, tháng",
        "Tổ Cảnh sát\ngiao thông",
        "Lực lượng CS khác,\nCAX được huy động",
        "Hình thức tuần tra,\nkiểm soát",
        "Nhiệm vụ",
        "Sử dụng xe tuần tra, kiểm soát,\nphương tiện, thiết bị kỹ thuật,\nnghiệp vụ, vũ khí, công cụ hỗ trợ"
    ]
    r2_tcs = []
    for h_text, w in zip(headers, col_widths):
        tcPr = make_tcPr_xml(w, shading="F2F2F2", v_align="center", borders=True)
        linesXml = "".join([f'<w:p>{make_pPr_xml("center", 20, 0, 240)}<w:r>{make_rPr_xml("Times New Roman", True, False, 20)}<w:t>{escape_xml(l)}</w:t></w:r></w:p>' for l in h_text.split('\n')])
        r2_tcs.append(f'<w:tc>{tcPr}{linesXml}</w:tc>')
    table_rows_xml.append(f'<w:tr><w:trPr><w:cantSplit/><w:tblHeader/></w:trPr>{"".join(r2_tcs)}</w:tr>')

    # Body Rows
    for day in parsed_days:
        if not day['tv_tos']: continue
        for s_idx, s in enumerate(day['tv_tos']):
            tcs = []
            if s_idx == 0:
                tcPr = make_tcPr_xml(col_widths[0], v_merge="restart", v_align="center", borders=True)
                p1 = f'<w:p>{make_pPr_xml("center", 10, 0, 200)}<w:r>{make_rPr_xml("Times New Roman", True, False, 20)}<w:t>{escape_xml(day["day"])}</w:t></w:r></w:p>'
                p2 = f'<w:p>{make_pPr_xml("center", 0, 0, 200)}<w:r>{make_rPr_xml("Times New Roman", True, False, 18)}<w:t>{escape_xml(day["date"])}</w:t></w:r></w:p>'
                tcs.append(f'<w:tc>{tcPr}{p1}{p2}</w:tc>')
            else:
                tcPr = make_tcPr_xml(col_widths[0], v_merge="continue", v_align="center", borders=True)
                tcs.append(f'<w:tc>{tcPr}<w:p>{make_pPr_xml("left", 0, 0, 200)}</w:p></w:tc>')

            # Col 2
            tc2Pr = make_tcPr_xml(col_widths[1], v_align="top", borders=True)
            p_col2 = []
            for l in s['col2_lines']:
                l = l.strip()
                l = re.sub(r'\bTổ\s+(\d)\s+(\d)\b', r'Tổ \1\2', l)
                pPr = make_pPr_xml("left", 15, 0, 200)
                if re.match(r'^Tổ\s+\d+', l, re.IGNORECASE):
                    p_col2.append(f'<w:p>{pPr}<w:r>{make_rPr_xml("Times New Roman", True, False, 20)}<w:t>{escape_xml(l)}</w:t></w:r></w:p>')
                elif l in ['Tổ trưởng', 'Tổ viên', 'Tổ  viên', 'Tổ phó', 'trưởng', 'viên', 'phó']:
                    role = l
                    if role == 'trưởng': role = 'Tổ trưởng'
                    if role == 'viên': role = 'Tổ viên'
                    if role == 'phó': role = 'Tổ phó'
                    p_col2.append(f'<w:p>{pPr}<w:r>{make_rPr_xml("Times New Roman", False, False, 20)}<w:t>{escape_xml(role)}</w:t></w:r></w:p>')
                else:
                    m = re.match(r'^(.*?)(Tổ\s+trưởng|Tổ\s+viên|Tổ\s+phó|trưởng|viên|phó)$', l, re.IGNORECASE)
                    if m:
                        role = m.group(2)
                        if role == 'trưởng': role = 'Tổ trưởng'
                        if role == 'viên': role = 'Tổ viên'
                        if role == 'phó': role = 'Tổ phó'
                        r1 = f'<w:r>{make_rPr_xml("Times New Roman", True, False, 20)}<w:t xml:space="preserve">{escape_xml(m.group(1).strip())} </w:t></w:r>'
                        r2 = f'<w:r>{make_rPr_xml("Times New Roman", False, False, 20)}<w:t>{escape_xml(role)}</w:t></w:r>'
                        p_col2.append(f'<w:p>{pPr}{r1}{r2}</w:p>')
                    elif re.match(r'^\d+\.\s*(Đ/c|[A-ZÀÁẢÃẠĂẰẮẲẴẶÂẦẤẨẪẬ])', l) or 'Đ/c' in l:
                        p_col2.append(f'<w:p>{pPr}<w:r>{make_rPr_xml("Times New Roman", True, False, 20)}<w:t>{escape_xml(l)}</w:t></w:r></w:p>')
                    else:
                        p_col2.append(f'<w:p>{pPr}<w:r>{make_rPr_xml("Times New Roman", False, False, 20)}<w:t>{escape_xml(l)}</w:t></w:r></w:p>')
            tcs.append(f'<w:tc>{tc2Pr}{"".join(p_col2) or "<w:p/>"}</w:tc>')

            # Col 3
            tc3Pr = make_tcPr_xml(col_widths[2], v_align="top", borders=True)
            p_col3 = [f'<w:p>{make_pPr_xml("left", 15, 0, 200)}<w:r>{make_rPr_xml("Times New Roman", False, False, 18)}<w:t>{escape_xml(l)}</w:t></w:r></w:p>' for l in s['col3_lines']]
            tcs.append(f'<w:tc>{tc3Pr}{"".join(p_col3) or "<w:p/>"}</w:tc>')

            # Col 4
            tc4Pr = make_tcPr_xml(col_widths[3], v_align="top", borders=True)
            p_col4 = []
            for l in s['col4_lines']:
                l = l.strip()
                pPr = make_pPr_xml("left", 15, 0, 200)
                if is_header_line(l):
                    p_col4.append(f'<w:p>{pPr}{format_docx_chainage_runs(l, True, 18)}</w:p>')
                elif l.startswith('-') and ':' in l:
                    colon_idx = l.index(':')
                    prefix = l[:colon_idx + 1]
                    content = l[colon_idx + 1:].strip()
                    r1 = f'<w:r>{make_rPr_xml("Times New Roman", True, False, 18)}<w:t xml:space="preserve">{escape_xml(prefix)} </w:t></w:r>'
                    r2 = format_docx_chainage_runs(content, False, 18)
                    p_col4.append(f'<w:p>{pPr}{r1}{r2}</w:p>')
                else:
                    p_col4.append(f'<w:p>{pPr}{format_docx_chainage_runs(l, False, 18)}</w:p>')
            tcs.append(f'<w:tc>{tc4Pr}{"".join(p_col4) or "<w:p/>"}</w:tc>')

            # Col 5
            tc5Pr = make_tcPr_xml(col_widths[4], v_align="top", borders=True)
            p_col5 = []
            for l in s['col5_lines']:
                l = l.strip()
                pPr = make_pPr_xml("left", 15, 0, 200)
                if is_header_line(l):
                    p_col5.append(f'<w:p>{pPr}<w:r>{make_rPr_xml("Times New Roman", True, False, 18)}<w:t>{escape_xml(l)}</w:t></w:r></w:p>')
                elif l.startswith('-') and ':' in l:
                    colon_idx = l.index(':')
                    prefix = l[:colon_idx + 1]
                    content = l[colon_idx + 1:].strip()
                    r1 = f'<w:r>{make_rPr_xml("Times New Roman", True, False, 18)}<w:t xml:space="preserve">{escape_xml(prefix)} </w:t></w:r>'
                    r2 = f'<w:r>{make_rPr_xml("Times New Roman", False, False, 18)}<w:t>{escape_xml(content)}</w:t></w:r>'
                    p_col5.append(f'<w:p>{pPr}{r1}{r2}</w:p>')
                else:
                    p_col5.append(f'<w:p>{pPr}<w:r>{make_rPr_xml("Times New Roman", False, False, 18)}<w:t>{escape_xml(l)}</w:t></w:r></w:p>')
            tcs.append(f'<w:tc>{tc5Pr}{"".join(p_col5) or "<w:p/>"}</w:tc>')

            # Col 6
            tc6Pr = make_tcPr_xml(col_widths[5], v_align="top", borders=True)
            p_col6 = []
            for l in s['col6_lines']:
                l = l.strip()
                pPr = make_pPr_xml("left", 15, 0, 200)
                is_veh = is_header_line(l) or l.startswith('*') or bool(re.search(r'\d{2}[A-Z]\d?\s*-\s*[\d\.]+', l))
                if is_veh:
                    p_col6.append(f'<w:p>{pPr}<w:r>{make_rPr_xml("Times New Roman", True, False, 18)}<w:t>{escape_xml(l)}</w:t></w:r></w:p>')
                elif l.startswith('-') and ':' in l:
                    colon_idx = l.index(':')
                    prefix = l[:colon_idx + 1]
                    content = l[colon_idx + 1:].strip()
                    r1 = f'<w:r>{make_rPr_xml("Times New Roman", True, False, 18)}<w:t xml:space="preserve">{escape_xml(prefix)} </w:t></w:r>'
                    r2 = f'<w:r>{make_rPr_xml("Times New Roman", False, False, 18)}<w:t>{escape_xml(content)}</w:t></w:r>'
                    p_col6.append(f'<w:p>{pPr}{r1}{r2}</w:p>')
                else:
                    p_col6.append(f'<w:p>{pPr}<w:r>{make_rPr_xml("Times New Roman", False, False, 18)}<w:t>{escape_xml(l)}</w:t></w:r></w:p>')
            tcs.append(f'<w:tc>{tc6Pr}{"".join(p_col6) or "<w:p/>"}</w:tc>')

            table_rows_xml.append(f'<w:tr>{"".join(tcs)}</w:tr>')

    agency_dept = doc_meta.get('agency_dept', '')
    agency_team = doc_meta.get('agency_team', '')
    header_date = doc_meta.get('header_date', '')
    doc_title = doc_meta.get('title', '')
    date_range = doc_meta.get('date_range', '')
    form_code = doc_meta.get('form_code', '')
    form_note = doc_meta.get('form_note', '')
    intro_text = doc_meta.get('intro_text', '')
    section2_text = doc_meta.get('section2_text', '')
    signer_doitruong = doc_meta.get('signer_doitruong', '')
    signer_lanhdao = doc_meta.get('signer_lanhdao', '')
    signer_doitruong_title = doc_meta.get('signer_doitruong_title', '')
    signer_lanhdao_title = doc_meta.get('signer_lanhdao_title', '')
    section2_heading = doc_meta.get('section2_heading', '')
    noi_nhan = doc_meta.get('noi_nhan', '')

    def _signer_title_runs(title):
        out = []
        for ln in [x.strip() for x in (title or '').split('\n') if x.strip()]:
            out.append(f'<w:p>{make_pPr_xml("center", 0, 0, 240)}<w:r>{make_rPr_xml("Times New Roman", True, False, 22)}<w:t>{escape_xml(ln)}</w:t></w:r></w:p>')
        return ''.join(out)

    intro_xml = ''
    if intro_text:
        intro_xml = f'<w:p>{make_pPr_xml("justify", 40, 0, 240)}<w:r>{make_rPr_xml("Times New Roman", False, False, 22)}<w:t xml:space="preserve">{escape_xml(intro_text)}</w:t></w:r></w:p>'
    after_table_xml = ''
    if section2_heading or section2_text:
        hl = section2_heading or '2. Thực hiện yêu cầu, nhiệm vụ khác của Trưởng phòng (nếu có):'
        after_table_xml += f'<w:p>{make_pPr_xml("left", 0, 40, 240)}<w:r>{make_rPr_xml("Times New Roman", True, False, 22)}<w:t>{escape_xml(hl)}</w:t></w:r></w:p>'
        if section2_text:
            after_table_xml += f'<w:p>{make_pPr_xml("justify", 40, 0, 240)}<w:r>{make_rPr_xml("Times New Roman", False, False, 22)}<w:t xml:space="preserve">{escape_xml(section2_text)}</w:t></w:r></w:p>'
    if signer_lanhdao_title or signer_doitruong_title or signer_lanhdao or signer_doitruong:
        left_cell = _signer_title_runs(signer_lanhdao_title) + f'<w:p>{make_pPr_xml("center", 0, 0, 240)}</w:p><w:p>{make_pPr_xml("center", 0, 0, 240)}</w:p><w:p>{make_pPr_xml("center", 0, 0, 240)}</w:p><w:p>{make_pPr_xml("center", 0, 0, 240)}</w:p>' + (f'<w:p>{make_pPr_xml("center", 0, 0, 240)}<w:r>{make_rPr_xml("Times New Roman", True, False, 22)}<w:t>{escape_xml(signer_lanhdao)}</w:t></w:r></w:p>' if signer_lanhdao else '')
        right_cell = _signer_title_runs(signer_doitruong_title) + f'<w:p>{make_pPr_xml("center", 0, 0, 240)}</w:p><w:p>{make_pPr_xml("center", 0, 0, 240)}</w:p><w:p>{make_pPr_xml("center", 0, 0, 240)}</w:p><w:p>{make_pPr_xml("center", 0, 0, 240)}</w:p>' + (f'<w:p>{make_pPr_xml("center", 0, 0, 240)}<w:r>{make_rPr_xml("Times New Roman", True, False, 22)}<w:t>{escape_xml(signer_doitruong)}</w:t></w:r></w:p>' if signer_doitruong else '')
        after_table_xml += '''<w:tbl>
        <w:tblPr>
            <w:tblW w:w="15000" w:type="dxa"/>
            <w:jc w:val="center"/>
            <w:tblBorders>
                <w:top w:val="none"/><w:left w:val="none"/><w:bottom w:val="none"/><w:right w:val="none"/><w:insideH w:val="none"/><w:insideV w:val="none"/>
            </w:tblBorders>
        </w:tblPr>
        <w:tblGrid>
            <w:gridCol w:w="8000"/>
            <w:gridCol w:w="7000"/>
        </w:tblGrid>
        <w:tr>
            <w:tc><w:tcPr><w:tcW w:w="8000" w:type="dxa"/></w:tcPr>''' + left_cell + '''</w:tc>
            <w:tc><w:tcPr><w:tcW w:w="7000" w:type="dxa"/></w:tcPr>''' + right_cell + '''</w:tc>
        </w:tr>
    </w:tbl>'''
    if noi_nhan:
        nn_lines = [_norm_verif_text(x) for x in noi_nhan.split('\n') if _norm_verif_text(x)]
        nn_xml = ''.join(
            f'<w:p>{make_pPr_xml("left", 0, 0, 240)}' + (f'<w:r>{make_rPr_xml("Times New Roman", False, True, 20)}<w:t>{escape_xml(ln)}</w:t></w:r>' if i == 0 else f'<w:r>{make_rPr_xml("Times New Roman", False, False, 20)}<w:t>{escape_xml(ln)}</w:t></w:r>') + '</w:p>'
            for i, ln in enumerate(nn_lines))
        after_table_xml += nn_xml

    document_xml = f'''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <w:body>
    <w:p>
        {make_pPr_xml("right", 30, 0, 200)}
        <w:r>{make_rPr_xml("Times New Roman", True, False, 20)}<w:t>{escape_xml(form_code)}</w:t></w:r>
        {('<w:r><w:rPr><w:sz w:val="18"/><w:szCs w:val="18"/></w:rPr><w:br/></w:r><w:r>' + make_rPr_xml("Times New Roman", False, True, 16) + '<w:t>' + escape_xml(form_note) + '</w:t></w:r>') if form_note else ''}
    </w:p>
    <w:tbl>
        <w:tblPr>
            <w:tblW w:w="15000" w:type="dxa"/>
            <w:jc w:val="center"/>
            <w:tblBorders>
                <w:top w:val="none"/><w:left w:val="none"/><w:bottom w:val="none"/><w:right w:val="none"/><w:insideH w:val="none"/><w:insideV w:val="none"/>
            </w:tblBorders>
        </w:tblPr>
        <w:tblGrid>
            <w:gridCol w:w="7000"/>
            <w:gridCol w:w="8000"/>
        </w:tblGrid>
        <w:tr>
            <w:tc>
                <w:tcPr><w:tcW w:w="7000" w:type="dxa"/></w:tcPr>
                <w:p>{make_pPr_xml("center", 20, 0, 200)}<w:r>{make_rPr_xml("Times New Roman", False, False, 22)}<w:t>{escape_xml(agency_dept)}</w:t></w:r></w:p>
                <w:p>{make_pPr_xml("center", 10, 0, 200)}<w:r>{make_rPr_xml("Times New Roman", True, False, 22)}<w:t>{escape_xml(agency_team)}</w:t></w:r></w:p>
            </w:tc>
            <w:tc>
                <w:tcPr><w:tcW w:w="8000" w:type="dxa"/></w:tcPr>
                <w:p>{make_pPr_xml("center", 20, 0, 200)}<w:r>{make_rPr_xml("Times New Roman", True, False, 22)}<w:t>CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</w:t></w:r></w:p>
                <w:p>{make_pPr_xml("center", 30, 0, 200)}<w:r>{make_rPr_xml("Times New Roman", True, False, 22)}<w:t>Độc lập - Tự do - Hạnh phúc</w:t></w:r></w:p>
                <w:p>{make_pPr_xml("center", 20, 0, 200)}<w:r>{make_rPr_xml("Times New Roman", False, True, 20)}<w:t>{escape_xml(header_date)}</w:t></w:r></w:p>
            </w:tc>
        </w:tr>
    </w:tbl>
    <w:p>
        {make_pPr_xml("center", 20, 50, 200)}
        <w:r>{make_rPr_xml("Times New Roman", True, False, 28)}<w:t>{escape_xml(doc_title)}</w:t></w:r>
    </w:p>
    <w:p>
        {make_pPr_xml("center", 60, 0, 200)}
        <w:r>{make_rPr_xml("Times New Roman", True, True, 22)}<w:t>{escape_xml(date_range)}</w:t></w:r>
    </w:p>
    {intro_xml}
    <w:tbl>
        <w:tblPr>
            <w:tblW w:w="15000" w:type="dxa"/>
            <w:jc w:val="center"/>
            <w:tblBorders>
                <w:top w:val="single" w:sz="4" w:space="0" w:color="000000"/>
                <w:left w:val="single" w:sz="4" w:space="0" w:color="000000"/>
                <w:bottom w:val="single" w:sz="4" w:space="0" w:color="000000"/>
                <w:right w:val="single" w:sz="4" w:space="0" w:color="000000"/>
                <w:insideH w:val="single" w:sz="4" w:space="0" w:color="000000"/>
                <w:insideV w:val="single" w:sz="4" w:space="0" w:color="000000"/>
            </w:tblBorders>
        </w:tblPr>
        <w:tblGrid>
            <w:gridCol w:w="1300"/>
            <w:gridCol w:w="2200"/>
            <w:gridCol w:w="1300"/>
            <w:gridCol w:w="3600"/>
            <w:gridCol w:w="2900"/>
            <w:gridCol w:w="3700"/>
        </w:tblGrid>
        {"".join(table_rows_xml)}
    </w:tbl>
    {after_table_xml}
    <w:sectPr>
        <w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/>
        <w:pgMar w:top="720" w:bottom="720" w:left="900" w:right="900" w:header="360" w:footer="360" w:gutter="0"/>
    </w:sectPr>
  </w:body>
</w:document>'''

    styles_xml = '''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault>
      <w:rPr>
        <w:rFonts w:ascii="Times New Roman" w:eastAsia="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>
        <w:sz w:val="24"/>
        <w:szCs w:val="24"/>
        <w:lang w:val="vi-VN"/>
      </w:rPr>
    </w:rPrDefault>
  </w:docDefaults>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
    <w:qFormat/>
  </w:style>
  <w:style w:type="table" w:default="1" w:styleId="TableNormal">
    <w:name w:val="Normal Table"/>
    <w:tblPr>
      <w:tblBorders>
        <w:top w:val="single" w:sz="4" w:space="0" w:color="000000"/>
        <w:left w:val="single" w:sz="4" w:space="0" w:color="000000"/>
        <w:bottom w:val="single" w:sz="4" w:space="0" w:color="000000"/>
        <w:right w:val="single" w:sz="4" w:space="0" w:color="000000"/>
        <w:insideH w:val="single" w:sz="4" w:space="0" w:color="000000"/>
        <w:insideV w:val="single" w:sz="4" w:space="0" w:color="000000"/>
      </w:tblBorders>
    </w:tblPr>
  </w:style>
</w:styles>'''

    font_table_xml = '''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:fonts xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:font w:name="Times New Roman">
    <w:panose1 w:val="02020603050405020304"/>
    <w:charset w:val="00"/>
    <w:family w:val="roman"/>
    <w:pitch w:val="variable"/>
  </w:font>
</w:fonts>'''

    content_types_xml = '''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
  <Override PartName="/word/fontTable.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.fontTable+xml"/>
</Types>'''

    root_rels_xml = '''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>'''

    document_rels_xml = '''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/fontTable" Target="fontTable.xml"/>
</Relationships>'''

    with zipfile.ZipFile(output_path, 'w', compression=zipfile.ZIP_DEFLATED) as z:
        z.writestr('[Content_Types].xml', content_types_xml.encode('utf-8'))
        z.writestr('_rels/.rels', root_rels_xml.encode('utf-8'))
        z.writestr('word/_rels/document.xml.rels', document_rels_xml.encode('utf-8'))
        z.writestr('word/document.xml', document_xml.encode('utf-8'))
        z.writestr('word/styles.xml', styles_xml.encode('utf-8'))
        z.writestr('word/fontTable.xml', font_table_xml.encode('utf-8'))


# ============================================================================
# TỰ KIỂM TRA SAU KHI XUẤT WORD: đối chiếu trực tiếp word/document.xml của
# file .docx vừa xuất với dữ liệu bóc từ KH tổng (PDF) theo 8 trường.
# ============================================================================

VERIFY_FIELDS = [
    ("date", "Ngày, tháng"),
    ("personnel", "Thành phần CBCS"),
    ("coordination", "Lực lượng phối hợp"),
    ("time", "Thời gian"),
    ("route_chainage", "Tuyến, địa bàn, lý trình"),
    ("form", "Hình thức TTKS"),
    ("duties", "Nhiệm vụ, chuyên đề"),
    ("equipment", "Phương tiện, thiết bị kỹ thuật"),
]

SUP_TITLES = r'(?:Thượng tá|Đại tá|Trung tá|Thiếu tá|Thượng úy|Đại úy|Trung úy|Thiếu úy)'


def _norm_verif_text(t):
    if not t:
        return ''
    t = str(t).replace('\u00a0', ' ')
    t = re.sub(r'\s+', ' ', t).strip()
    # Xuất Word in đậm nhãn '...:' rồi thêm 1 dấu cách trước nội dung -> chuẩn hóa ':' + khoảng trắng
    t = re.sub(r'\s*:\s*', ': ', t).strip()
    return t


def _norm_verif_lines(lines):
    return [_norm_verif_text(l) for l in (lines or []) if _norm_verif_text(l)]


def _chainage_tokens(text):
    return [f"{a}+{b}" for a, b in re.findall(r'(?<![A-Za-z0-9])(\d+)\s*\+\s*(\d+)', _norm_verif_text(text))]


def _time_tokens(text):
    out = []
    for h1, m1, h2, m2 in re.findall(r'(\d{1,2})h(\d{2})\s*[-–—]\s*(\d{1,2})h(\d{2})', _norm_verif_text(text)):
        out.append(f"{int(h1):02d}h{m1}-{int(h2):02d}h{m2}")
    return out


def _split_col4_sections(lines):
    """Tách cột 4 (Hình thức tuần tra, kiểm soát) thành headings, tuyến/địa bàn, thời gian."""
    headings, tuyen, times = [], [], []
    cur = None
    for raw in lines or []:
        l = _norm_verif_text(raw)
        if not l:
            continue
        if l.startswith('*') or re.match(r'^\d+\.\s', l):
            headings.append(l.rstrip(':').strip())
            cur = None
            continue
        m = re.match(r'^-\s*([^:]{2,40}):\s*(.*)$', l)
        if m:
            key = _norm_verif_text(m.group(1)).lower()
            if key.startswith('tuyến'):
                cur = 'tuyen'
                tuyen.append(m.group(2))
                continue
            if key.startswith('thời gian'):
                cur = 'time'
                times.append(m.group(2))
                continue
            cur = None
            continue
        if cur == 'tuyen':
            tuyen.append(l)
        elif cur == 'time':
            times.append(l)
    return headings, _norm_verif_text(' '.join(tuyen)), _norm_verif_text(' '.join(times))


def parse_docx_document_xml(xml_text):
    """Đọc word/document.xml: trả về paragraphs + tables (ô có vMerge, đoạn, run kèm cờ chỉ số trên)."""
    import xml.etree.ElementTree as ET
    W = '{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'
    root = ET.fromstring(xml_text.encode('utf-8') if isinstance(xml_text, str) else xml_text)
    body = root.find(W + 'body')

    def read_para(p):
        runs = []
        for r in p.findall(W + 'r'):
            rPr = r.find(W + 'rPr')
            sup = False
            if rPr is not None:
                va = rPr.find(W + 'vertAlign')
                if va is not None and va.get(W + 'val') == 'superscript':
                    sup = True
            txt = ''.join(t.text or '' for t in r.findall(W + 't'))
            runs.append({'text': txt, 'sup': sup})
        return runs

    paragraphs, tables = [], []
    if body is None:
        return {'paragraphs': paragraphs, 'tables': tables}
    for child in list(body):
        if child.tag == W + 'p':
            paragraphs.append(''.join(r['text'] for r in read_para(child)))
        elif child.tag == W + 'tbl':
            rows = []
            for tr in child.findall(W + 'tr'):
                cells = []
                for tc in tr.findall(W + 'tc'):
                    tcPr = tc.find(W + 'tcPr')
                    vm = None
                    if tcPr is not None:
                        vme = tcPr.find(W + 'vMerge')
                        if vme is not None:
                            vm = vme.get(W + 'val') or 'continue'
                    paras = [read_para(p) for p in tc.findall(W + 'p')]
                    cells.append({'paras': paras, 'vmerge': vm})
                rows.append(cells)
            tables.append(rows)
    return {'paragraphs': paragraphs, 'tables': tables}


def _find_schedule_table_parsed(tables):
    for rows in tables:
        if len(rows) < 2:
            continue
        head_txt = ' '.join(''.join(r['text'] for r in p) for c in rows[1] for p in c['paras'])
        if 'Ngày' in head_txt and ('Hình thức' in head_txt or 'Tổ Cảnh sát' in head_txt):
            return rows
    return None


def _extract_exported_shifts(parsed_doc):
    table = _find_schedule_table_parsed(parsed_doc.get('tables', []))
    if table is None:
        return None
    out = []
    cur_day, cur_date = '', ''
    for cells in table[2:]:
        if len(cells) < 6:
            continue
        c0 = cells[0]
        if c0['vmerge'] == 'restart':
            txts = [_norm_verif_text(''.join(r['text'] for r in p)) for p in c0['paras']]
            txts = [t for t in txts if t]
            cur_day = txts[0] if len(txts) > 0 else ''
            cur_date = txts[1] if len(txts) > 1 else ''
        def cell_lines(c):
            return [_norm_verif_text(''.join(r['text'] for r in p)) for p in c['paras'] if _norm_verif_text(''.join(r['text'] for r in p))]
        out.append({
            'day': cur_day, 'date': cur_date,
            'col2': cell_lines(cells[1]),
            'col3': cell_lines(cells[2]),
            'col4': cell_lines(cells[3]),
            'col4_runs': [[r for r in p] for p in cells[3]['paras']],
            'col5': cell_lines(cells[4]),
            'col6': cell_lines(cells[5]),
        })
    return out


def _expected_shifts_from_pdf(elements, team_key, roster):
    inv = extract_shift_inventory(elements)
    exp_days = []
    for d in inv:
        shifts = []
        for raw in d['shifts']:
            c2_lines = _clean_shift_lines(group_elements_to_lines(raw['cols'][2]))
            entries = parse_officer_entries(c2_lines)
            included, _w, _nc = _classify_shift_for_team(entries, team_key, roster)
            if not included:
                continue
            s3 = _clean_shift_lines(group_elements_to_lines(raw['cols'][3]))
            s4 = _clean_shift_lines(group_elements_to_lines(raw['cols'][4]))
            s5 = _clean_shift_lines(group_elements_to_lines(raw['cols'][5]))
            s6 = _clean_shift_lines(group_elements_to_lines(raw['cols'][6]))
            raw4 = ' '.join(group_elements_to_lines(raw['cols'][4]))
            rendered = render_col2_entries(c2_lines, roster, raw['to_name'])
            exp_col2 = rendered[0] if rendered else c2_lines
            shifts.append({
                'source': raw, 'day': d['day'], 'date': d['date'],
                'entries': entries,
                'col2': _norm_verif_lines(exp_col2),
                'col3': _norm_verif_lines(s3),
                'col4': _norm_verif_lines(s4),
                'col5': _norm_verif_lines(s5),
                'col6': _norm_verif_lines(s6),
                'raw_chainage': _chainage_tokens(raw4),
            })
        for idx, sh in enumerate(shifts):
            # đánh số lại tiêu đề 'Tổ k' theo ngày giống bước xuất Word
            if sh['col2']:
                sh['col2'][0] = f"Tổ {idx + 1}"
            else:
                sh['col2'] = [f"Tổ {idx + 1}"]
        if shifts:
            exp_days.append({'day': d['day'], 'date': d['date'], 'shifts': shifts})
    return exp_days


def _canon_name(name, known):
    std = match_name_to_roster(name, known)
    return std or _norm_verif_text(name)


def _all_known_roster():
    known = []
    for t in TEAMS.values():
        for o in t['officers']:
            if o not in known:
                known.append(o)
    return known


def _verify_shift_pair(exp, got, row_idx_in_day, known, fields):
    def add_issue(field_key, msg):
        fields[field_key]['issues'].append(msg)
    day_label = exp['day']

    # 1. Ngày, tháng
    if _norm_verif_text(got['day']) != _norm_verif_text(exp['day']) or _norm_verif_text(got['date']) != _norm_verif_text(exp['date']):
        add_issue('date', f"{day_label} ca #{row_idx_in_day}: ngày xuất '{got['day']} {got['date']}' khác KH tổng '{exp['day']} {exp['date']}'")

    # 2. Thành phần CBCS (cột 2): tiêu đề Tổ k + danh sách (tên, chức vụ)
    got_entries = parse_officer_entries(got['col2'])
    got_names = [_canon_name(n, known) for n, _r in got_entries]
    got_roles = [_norm_verif_text(r) for _n, r in got_entries]
    exp_names = [_canon_name(n, known) for n, _r in exp['entries']]
    exp_roles = [_norm_verif_text(r) for _n, r in exp['entries']]
    if got_names != exp_names or got_roles != exp_roles:
        add_issue('personnel', f"{day_label} ca #{row_idx_in_day}: thành phần CBCS xuất ({len(got_names)} người) khác KH tổng ({len(exp_names)} người): xuất={list(zip(got_names, got_roles))} nguồn={list(zip(exp_names, exp_roles))}")
    else:
        head = got['col2'][0] if got['col2'] else ''
        if not re.match(rf'^Tổ\s+{row_idx_in_day}$', head):
            add_issue('personnel', f"{day_label} ca #{row_idx_in_day}: tiêu đề ca xuất '{head}' không đúng thứ tự 'Tổ {row_idx_in_day}'")

    # 3. Lực lượng phối hợp (cột 3)
    if got['col3'] != exp['col3']:
        add_issue('coordination', f"{day_label} ca #{row_idx_in_day}: lực lượng phối hợp khác KH tổng: xuất={got['col3']} nguồn={exp['col3']}")

    # 4-6. Cột 4: Thời gian, Tuyến/địa bàn/lý trình, Hình thức TTKS
    got_h, got_tuyen, got_time = _split_col4_sections(got['col4'])
    exp_h, exp_tuyen, exp_time = _split_col4_sections(exp['col4'])
    if _time_tokens(got_time) != _time_tokens(exp_time) or _norm_verif_text(got_time) != _norm_verif_text(exp_time):
        add_issue('time', f"{day_label} ca #{row_idx_in_day}: thời gian xuất '{got_time}' khác KH tổng '{exp_time}'")
    got_chain = _chainage_tokens(' '.join(got['col4']))
    if got_chain != exp['raw_chainage']:
        add_issue('route_chainage', f"{day_label} ca #{row_idx_in_day}: mốc lý trình xuất {got_chain} khác KH tổng {exp['raw_chainage']}")
    if got_tuyen != exp_tuyen:
        add_issue('route_chainage', f"{day_label} ca #{row_idx_in_day}: tuyến/địa bàn xuất '{got_tuyen[:200]}' khác KH tổng '{exp_tuyen[:200]}'")
    if got_h != exp_h:
        add_issue('form', f"{day_label} ca #{row_idx_in_day}: hình thức TTKS xuất {got_h} khác KH tổng {exp_h}")

    # Thứ tự nội dung toàn cột 4 phải trùng khớp nguyên văn (sau chuẩn hóa khoảng trắng)
    if got['col4'] != exp['col4']:
        add_issue('route_chainage', f"{day_label} ca #{row_idx_in_day}: nội dung cột Hình thức tuần tra, kiểm soát khác KH tổng")

    # Kiểm tra số mét sau dấu '+' được giữ đúng chỉ số trên trong XML
    sup_tokens = []
    for para_runs in got['col4_runs']:
        for r in para_runs:
            if r['sup']:
                sup_tokens.append(re.sub(r'\s+', '', r['text'] or ''))
    # đối chiếu chính xác: mỗi run chỉ số trên phải chứa phần '+NNN' của đúng số mốc
    sup_plus = [re.sub(r'\s+', '', t) for t in sup_tokens]
    needed_plus = [tok[tok.index('+'):] for tok in got_chain]
    if needed_plus:
        leftover = list(sup_plus)
        for np_ in needed_plus:
            if np_ in leftover:
                leftover.remove(np_)
            else:
                add_issue('route_chainage', f"{day_label} ca #{row_idx_in_day}: số mét '{np_}' không được giữ dưới dạng chỉ số trên")
                break

    # 7. Nhiệm vụ, chuyên đề (cột 5)
    if got['col5'] != exp['col5']:
        add_issue('duties', f"{day_label} ca #{row_idx_in_day}: nhiệm vụ/chuyên đề khác KH tổng")
    got_items = re.findall(r'^\((\d+)\)', ' '.join(got['col5']))
    exp_items = re.findall(r'^\((\d+)\)', ' '.join(exp['col5']))
    if got_items != exp_items:
        add_issue('duties', f"{day_label} ca #{row_idx_in_day}: số chuyên đề ({len(got_items)}) khác KH tổng ({len(exp_items)})")

    # 8. Phương tiện, thiết bị kỹ thuật (cột 6)
    if got['col6'] != exp['col6']:
        add_issue('equipment', f"{day_label} ca #{row_idx_in_day}: phương tiện/thiết bị kỹ thuật khác KH tổng")


def _shift_signature(rec):
    return (_norm_verif_text(rec.get('day')), ' | '.join(rec.get('col2') or []), ' | '.join(rec.get('col4') or []))


DOCX_REQUIRED_PARTS = ['[Content_Types].xml', '_rels/.rels', 'word/_rels/document.xml.rels', 'word/document.xml', 'word/styles.xml', 'word/fontTable.xml']
_JC_ALLOWED = {'start', 'center', 'end', 'both', 'mediumKashida', 'distribute', 'numTab', 'highKashida', 'lowKashida', 'thaiDistribute', 'left', 'right'}


def _check_docx_structure(xml_text, zip_names=None):
    """Rà các lỗi cấu trúc OOXML đã từng làm Word báo 'Word experienced an error trying to open the file'."""
    import xml.etree.ElementTree as ET
    W = '{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'
    issues = []
    if zip_names is not None:
        for part in DOCX_REQUIRED_PARTS:
            if part not in zip_names:
                issues.append(f"Cấu trúc OOXML: thiếu thành phần {part} trong gói .docx")
    try:
        root = ET.fromstring(xml_text.encode('utf-8') if isinstance(xml_text, str) else xml_text)
    except Exception as e:
        issues.append(f"Cấu trúc OOXML: word/document.xml không đọc được ({e})")
        return issues
    for jc in root.iter(W + 'jc'):
        val = jc.get(W + 'val')
        if val is not None and val not in _JC_ALLOWED:
            issues.append(f"Cấu trúc OOXML: w:jc nhận giá trị không hợp lệ '{val}' (schema ST_Jc)")
            break
    for pg in root.iter(W + 'pgMar'):
        missing = [a for a in ('top', 'right', 'bottom', 'left', 'header', 'footer', 'gutter') if pg.get(W + a) is None]
        if missing:
            issues.append("Cấu trúc OOXML: w:pgMar thiếu thuộc tính bắt buộc " + ', '.join('w:' + a for a in missing))
    for trPr in root.iter(W + 'trPr'):
        kids = [c.tag for c in list(trPr)]
        if W + 'tblHeader' in kids and W + 'cantSplit' in kids and kids.index(W + 'cantSplit') > kids.index(W + 'tblHeader'):
            issues.append("Cấu trúc OOXML: w:trPr sai thứ tự con (w:cantSplit phải đứng trước w:tblHeader)")
            break
    for tcMar in root.iter(W + 'tcMar'):
        order = {'top': 0, 'start': 1, 'left': 2, 'bottom': 3, 'end': 4, 'right': 5}
        kids = [c.tag.replace(W, '') for c in list(tcMar)]
        seq = [order[k] for k in kids if k in order]
        if seq != sorted(seq):
            issues.append("Cấu trúc OOXML: w:tcMar sai thứ tự con (top, left, bottom, right)")
            break
    return issues


def verify_exported_docx(docx_path, elements, doc_meta, team_key, roster=None):
    """Đối chiếu trực tiếp file Word (.docx) vừa xuất với KH tổng (PDF).
    Trả về báo cáo dict {ok, fields, issues, missing, extra, duplicates, shared_shifts, ...}."""
    team_key = normalize_team_key(team_key) or DEFAULT_TEAM
    if roster is None:
        roster = TEAMS[team_key]['officers']
    if doc_meta is None:
        doc_meta = {}
    elements_fixed = fix_split_to_headers(elements)
    fields = {k: {'label': lab, 'checked': 0, 'issues': []} for k, lab in VERIFY_FIELDS}
    report = {
        'team': team_key,
        'team_label': TEAMS[team_key]['label'],
        'ok': False,
        'shifts_expected': 0,
        'shifts_exported': 0,
        'shifts_checked': 0,
        'missing': [],
        'extra': [],
        'duplicates': [],
        'shared_shifts': [],
        'fields': fields,
        'meta_issues': [],
        'classification_warnings': list(doc_meta.get('warnings') or []),
    }

    with zipfile.ZipFile(docx_path, 'r') as z:
        zip_names = set(z.namelist())
        xml_text = z.read('word/document.xml').decode('utf-8')
    parsed = parse_docx_document_xml(xml_text)
    got_shifts = _extract_exported_shifts(parsed)
    if got_shifts is None:
        report['meta_issues'].append("Không tìm thấy bảng Kế hoạch 6 cột trong file Word xuất ra.")
        return report

    exp_days = _expected_shifts_from_pdf(elements_fixed, team_key, roster)
    known = _all_known_roster()
    for o in roster:
        if o not in known:
            known.append(o)
    expected = []
    for d in exp_days:
        for sh in d['shifts']:
            expected.append(sh)

    report['shifts_expected'] = len(expected)
    report['shifts_exported'] = len(got_shifts)

    # Ca trùng tổ: ca được phân vào cả 2 tổ
    other_keys = [k for k in TEAMS if k != team_key]
    shared = []
    for sh in expected:
        raw = sh['source']
        for ok_ in other_keys:
            other_roster = TEAMS[ok_]['officers']
            inc_other, _w, _nc = _classify_shift_for_team(sh['entries'], ok_, other_roster)
            if inc_other:
                shared.append(f"{sh['day']} — {raw['to_name']} ({_shift_leader(sh['entries'])}): xuất hiện ở cả {TEAMS[team_key]['label']} và {TEAMS[ok_]['label']}")
    report['shared_shifts'] = shared

    # Ghép theo ngày + thứ tự, phát hiện thiếu / thừa / trùng
    exp_by_day = {}
    for sh in expected:
        exp_by_day.setdefault(sh['day'], []).append(sh)
    got_by_day = {}
    for g in got_shifts:
        got_by_day.setdefault(_norm_verif_text(g['day']), []).append(g)

    for day, exps in exp_by_day.items():
        gots = got_by_day.pop(day, [])
        if len(gots) < len(exps):
            for sh in exps[len(gots):]:
                report['missing'].append(f"{day} — {sh['source']['to_name']} ({_shift_leader(sh['entries'])})")
        elif len(gots) > len(exps):
            for g in gots[len(exps):]:
                report['extra'].append(f"{day} — dòng xuất thừa: {' / '.join(g['col2'][:3])}")
        for i, (sh, g) in enumerate(zip(exps, gots), start=1):
            for k, _lab in VERIFY_FIELDS:
                fields[k]['checked'] += 1
            _verify_shift_pair(sh, g, i, known, fields)
            report['shifts_checked'] += 1
    for day, gots in got_by_day.items():
        for g in gots:
            report['extra'].append(f"{day} — dòng ngày không có trong KH tổng: {' / '.join(g['col2'][:3])}")

    # Trùng lặp trong file xuất (cùng ngày, cùng CBCS, cùng cột 4)
    from collections import Counter
    got_sig = Counter(_shift_signature(g) for g in got_shifts)
    exp_sig = Counter(_shift_signature(sh) for sh in expected)
    for sig, cnt in got_sig.items():
        if cnt > exp_sig.get(sig, 0):
            report['duplicates'].append(f"{sig[0]} — ca bị xuất lặp {cnt} lần: {' / '.join(sig[1].split(' | ')[:2])}")

    # Đối chiếu siêu dữ liệu / thể thức: gom toàn bộ văn bản trong body (đoạn văn + bảng) theo thứ tự
    text_chunks = []
    for p_txt in parsed.get('paragraphs', []):
        text_chunks.append(p_txt)
    for tbl in parsed.get('tables', []):
        for row in tbl:
            for cell in row:
                for para_runs in cell['paras']:
                    text_chunks.append(''.join(r['text'] for r in para_runs))
    all_text = _norm_verif_text(' '.join(text_chunks))
    checks = [
        ('form_code', 'Mã biểu mẫu', doc_meta.get('form_code', '')),
        ('form_note', 'Ghi chú biểu mẫu', doc_meta.get('form_note', '')),
        ('agency_dept', 'Tên cơ quan', doc_meta.get('agency_dept', '')),
        ('agency_team', 'Tên đội', doc_meta.get('agency_team', '')),
        ('header_date', 'Ngày ban hành', doc_meta.get('header_date', '')),
        ('title', 'Tiêu đề', doc_meta.get('title', '')),
        ('date_range', 'Khoảng thời gian', doc_meta.get('date_range', '')),
        ('intro_text', 'Căn cứ (mục 1)', doc_meta.get('intro_text', '')),
        ('section2_heading', 'Tiêu đề mục 2', doc_meta.get('section2_heading', '')),
        ('section2_text', 'Nội dung mục 2', doc_meta.get('section2_text', '')),
        ('signer_lanhdao_title', 'Chức vụ lãnh đạo', doc_meta.get('signer_lanhdao_title', '')),
        ('signer_lanhdao', 'Người ký lãnh đạo', doc_meta.get('signer_lanhdao', '')),
        ('signer_doitruong_title', 'Chức vụ đội trưởng', doc_meta.get('signer_doitruong_title', '')),
        ('signer_doitruong', 'Người ký đội trưởng', doc_meta.get('signer_doitruong', '')),
    ]
    for key, label, val in checks:
        if not _norm_verif_text(val):
            continue
        if _norm_verif_text(val) not in all_text:
            report['meta_issues'].append(f"Thiếu/sai {label}: '{_norm_verif_text(val)[:80]}' không có trong file Word xuất ra")
    if _norm_verif_text(doc_meta.get('noi_nhan', '')):
        if 'Nơi nhận' not in all_text:
            report['meta_issues'].append("Thiếu mục 'Nơi nhận' trong file Word xuất ra")

    # Kiểm tra cấu trúc OOXML (ISO/IEC 29500-1): các lỗi này làm Microsoft Word từ chối mở file
    report['meta_issues'].extend(_check_docx_structure(xml_text, zip_names))

    # Kết luận: chỉ ok khi không còn sai lệch nào
    total_issues = sum(len(f['issues']) for f in fields.values()) + len(report['missing']) + len(report['extra']) + len(report['duplicates']) + len(report['meta_issues'])
    report['total_issues'] = total_issues
    report['ok'] = (total_issues == 0 and report['shifts_expected'] == report['shifts_exported'] and report['shifts_checked'] == report['shifts_expected'])
    return report


def format_verification_report(report):
    lines = []
    team_label = report.get('team_label', '')
    if report.get('ok'):
        lines.append(f"[OK] Tự kiểm tra file Word với KH tổng ({team_label}): {report['shifts_checked']}/{report['shifts_expected']} ca khớp đủ 8 trường.")
    else:
        lines.append(f"[!] Tự kiểm tra file Word với KH tổng ({team_label}): {report['shifts_checked']}/{report['shifts_expected']} ca đã đối chiếu, CÒN {report.get('total_issues', 0)} sai lệch chưa xác nhận!")
    # per-field summary
    for k, lab in VERIFY_FIELDS:
        f = report['fields'].get(k, {})
        n_iss = len(f.get('issues', []))
        status = 'khớp' if n_iss == 0 else f'{n_iss} lỗi'
        lines.append(f"    - {lab}: {status} ({f.get('checked', 0)} ca)")
    if report.get('missing'):
        lines.append("    - Ca thiếu: " + '; '.join(report['missing']))
    if report.get('extra'):
        lines.append("    - Dòng thừa: " + '; '.join(report['extra']))
    if report.get('duplicates'):
        lines.append("    - Ca trùng: " + '; '.join(report['duplicates']))
    if report.get('shared_shifts'):
        lines.append("    - Ca xuất hiện ở nhiều tổ: " + '; '.join(report['shared_shifts']))
    for k, lab in VERIFY_FIELDS:
        for msg in report['fields'].get(k, {}).get('issues', []):
            lines.append(f"    - [{lab}] {msg}")
    for msg in report.get('meta_issues', []):
        lines.append(f"    - [Thể thức] {msg}")
    if report.get('classification_warnings'):
        lines.append("    - Cảnh báo phân loại ca (cần xác nhận):")
        for w in report['classification_warnings']:
            lines.append(f"        * {w}")
    return '\n'.join(lines)


def ask_team_interactive():
    print("Chọn Tổ cần tách ca:")
    print("  1. Tổ Trà Vinh (mặc định)")
    print("  2. Tổ Châu Thành")
    print("  3. Cả 2 Tổ (xuất 2 file Word riêng)")
    choice = input("Nhập 1, 2 hoặc 3 (Enter = 1): ").strip()
    if choice == "2":
        return "CT"
    if choice == "3":
        return "ALL"
    return "TV"


if __name__ == "__main__":
    if len(sys.argv) > 1:
        pdf_file = sys.argv[1]
        out_docx = None
        team = None
        args = sys.argv[2:]
        i = 0
        while i < len(args):
            a = args[i]
            if a == "--output-docx" and i + 1 < len(args):
                out_docx = args[i + 1]; i += 2; continue
            if a in ("--team", "-t", "--to") and i + 1 < len(args):
                team = args[i + 1]; i += 2; continue
            if a.startswith("--team="):
                team = a.split("=", 1)[1]; i += 1; continue
            out_docx = a
            i += 1
        process_schedule(pdf_file, output_docx=out_docx, team=team or DEFAULT_TEAM)
    else:
        # Prompt user interactively
        print("=== PHẦN MỀM TÁCH TỔ TUẦN TRA CSGT (OFFLINE) ===")
        pdf_path = input("Kéo thả hoặc nhập đường dẫn file PDF Kế hoạch tuần: ").strip().strip("'\"")
        if pdf_path and os.path.exists(pdf_path):
            team_key = ask_team_interactive()
            process_schedule(pdf_path, output_docx=None, team=team_key)
            input("\nNhấn Enter để kết thúc...")
        else:
            print("Không tìm thấy file PDF. Vui lòng kiểm tra lại đường dẫn!")
