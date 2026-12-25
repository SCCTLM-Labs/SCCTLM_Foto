/*
 * Phối cảnh › Lưới 3D: giao diện, dùng chung cho thẻ trong panel (index.html) và cửa sổ lớn (grid3d.html, có data-big).
 * Toán ở box-grid-geometry.js, đọc ảnh ở box-grid-photo.js, vẽ vào Photoshop ở jsx/box-grid.jsx.
 */
(function () {
    'use strict';
    var root = document.querySelector('.bg3'), G = window.scctlmFotoBoxGrid, P = window.scctlmFotoBoxPhoto, F = window.scctlmFotoBoxFree, M = window.scctlmFotoBoxSurface, K = window.scctlmFotoBoxMockup;
    if (!root || !G || !P || !F || !M || !K) return;
    var BIG = root.hasAttribute('data-big'), WINDOW_ID = 'vn.scctlm.foto.grid3d', EVENT = 'vn.scctlm.foto.grid3d.sync', KEY = 'scctlm.foto.boxgrid.v2', HIT = 13, SNAP = 9;
    var C = { floor: '#b8ee8a', walls: '#64d5f0', ceil: '#d984f7', rx: '#ff5566', ry: '#7ed321', rz: '#4a9bff', items: '#eb947f', top: '#2fd19a', foot: '#ffc93c', line: '#ffffff' };
    var isUxp = !!(window.scctlmFotoHost && window.scctlmFotoHost.isUxp), cs = window.CSInterface ? new window.CSInterface() : null;

    /* ---------- Khung giao diện ---------- */
    function ic(d) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + d + '</svg>'; }
    function tool(act, title, d, extra) { return '<button type="button" class="bg3-ic" data-act="' + act + '" title="' + title + '" aria-label="' + title + '"' + (extra || '') + '>' + ic(d) + '</button>'; }
    function slide(k, label, title) { return '<div class="slider-row" title="' + title + '"><span class="bg3-lab">' + label + '</span><input type="range" data-range="' + k + '" min="0" max="1000" step="1" aria-label="' + label + '"><output></output></div>'; }
    // Nút icon: tên và công dụng nằm ở tooltip
    function pic1(attr, k, title, d, extra) { return '<button type="button" class="bg3-chip bg3-pic" ' + attr + '="' + k + '" title="' + title + '" aria-label="' + title + '"' + (extra === undefined ? ' aria-pressed="false"' : extra) + '>' + ic(d) + '</button>'; }
    // Icon có màu riêng của nét lưới: bật thì icon mang màu đó, tắt thì xám
    function tint(attr, k, title, d, c) { return pic1(attr, k, title, d, ' aria-pressed="false" data-tint style="--c:' + c + '"'); }
    function group(label, list) { return '<span class="bg3-lab">' + label + '</span><div class="bg3-chips">' + list.join('') + '</div>'; }
    root.innerHTML = '<div class="bg3-main"><div class="bg3-head"><span class="bg3-title">Lưới 3D</span><span class="bg3-badge"></span><div class="bg3-tools">' +
        tool('photo', 'Hiện ảnh đang mở làm nền', '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M4 18l5-5 3 3 3-3 5 5"/>', ' aria-pressed="false"') +
        tool('undo', 'Hoàn tác (Ctrl Z)', '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>') + tool('reset', 'Đặt lại từ đầu', '<path d="M20 12a8 8 0 1 1-2.500-5.800"/><path d="M20 3v5h-5"/>') + '</div></div>' +
        '<div class="bg3-stage"><canvas class="bg3-canvas" tabindex="0" role="application" aria-label="Lưới phối cảnh. Kéo góc để khớp ảnh, nhấn vào lưới rồi kéo để dời lưới, giữ Space và kéo để di chuyển hình, lăn chuột để phóng to."></canvas>' +
        '<div class="bg3-float">' + tool('move', 'Dời lưới từ bất kỳ chỗ nào (bình thường chỉ cần nhấn vào lưới rồi kéo)', '<path d="M12 3v18M3 12h18M12 3l-2.500 2.500M12 3l2.500 2.500M12 21l-2.500-2.500M12 21l2.500-2.500M3 12l2.500-2.500M3 12l2.500 2.500M21 12l-2.500-2.500M21 12l-2.500 2.500"/>', ' aria-pressed="false"') +
        tool('snap', 'Bắt dính vào góc và cạnh (giữ Ctrl để tắt tạm)', '<path d="M6 4v8a6 6 0 0 0 12 0V4M6 8h4M14 8h4M10 4v8a2 2 0 0 0 4 0V4M6 4h4M14 4h4"/>', ' aria-pressed="true"') +
        tool('view', 'Vừa khung (bấm đúp chỗ trống)', '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>') + '</div>' +
        '<svg class="bg3-ball" viewBox="0 0 96 96" role="img" aria-label="Trục xoay: kéo để xoay, bấm đầu trục để nhìn thẳng"><circle class="bg" cx="48" cy="48" r="46"/><g></g></svg></div>' +
        '<p class="bg3-note" aria-live="polite"></p>' +
        (BIG || isUxp ? '' : '<button type="button" class="bg3-open" data-act="open" title="Kéo góc chính xác hơn trong cửa sổ lớn">' + ic('<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>') + '<span>Mở cửa sổ Lưới 3D lớn</span></button>') + '</div>' +
        '<div class="bg3-side"><div class="bg3-seg" data-set="mode" role="radiogroup" aria-label="Cách dựng lưới">' +
        [['free', 'Tự do', 'Kéo từng góc và điểm tụ độc lập, uốn cong được, hợp ảnh góc rộng', '<path d="M3 13L11 6l10 4-7 9z"/><circle cx="3" cy="13" r="1.4"/><circle cx="11" cy="6" r="1.4"/><circle cx="21" cy="10" r="1.4"/><circle cx="14" cy="19" r="1.4"/>'],
            ['surface', 'Mặt cong', 'Tấm lưới cong ôm mặt bàn, tường, thân chai', '<path d="M3 7c5-4 13-4 18 0v10c-5-4-13-4-18 0z"/><path d="M9 4.500v10M15 4.500v10M3 12c5-4 13-4 18 0"/>'],
            ['box', 'Góc', 'Ghim 8 góc hộp vào ảnh, góc máy tự tính', '<path d="M12 3l8 4.500v9L12 21l-8-4.500v-9zM4 7.500l8 4.500 8-4.500M12 12v9"/>'],
            ['camera', 'Xoay máy', 'Tự chọn góc nhìn: kéo ngoài lưới hoặc quả cầu để xoay', '<path d="M20 12a8 8 0 1 1-2.500-5.800"/><path d="M20 3v5h-5"/><circle cx="12" cy="12" r="2"/>'],
            ['marks', 'Kẻ vạch', 'Đặt 4 vạch lên các cạnh trong ảnh, góc máy tự tính', '<path d="M4 8l16-4M4 13l16-1M4 18l16 2"/>']].map(function (m) { return '<button type="button" role="radio" value="' + m[0] + '" title="' + m[2] + '">' + ic(m[3]) + '<span>' + m[1] + '</span></button>'; }).join('') + '</div>' +
        '<div class="bg3-row" data-for="surface">' + group('Dáng', [
            pic1('data-shape', 'table', 'Bàn: mặt bàn có mép cong', '<path d="M7 7h10l5 7c-6 3-14 3-20 0z"/><path d="M5 15.500V20M19 15.500V20"/>'),
            pic1('data-shape', 'wall', 'Tường: bức tường hoặc phông nền cong', '<path d="M3 5c6 3 12 3 18 0v14c-6-3-12-3-18 0z"/><path d="M9 7v10.500M15 7v10.500"/>'),
            pic1('data-shape', 'tube', 'Trụ: thân chai, lon, cốc', '<ellipse cx="12" cy="5.500" rx="6" ry="2.500"/><path d="M6 5.500v13c0 1.400 2.700 2.500 6 2.500s6-1.100 6-2.500v-13"/>'),
            pic1('data-shape', 'ball', 'Cầu: bề mặt phồng tròn', '<circle cx="12" cy="12" r="9"/><path d="M3 12c5 3 13 3 18 0M12 3c-4 5-4 13 0 18"/>'),
            '<i class="bg3-bar"></i>',
            pic1('data-act', 'hug', 'Tự ôm mép: đặt 4 góc trước, rồi bấm để từng cạnh cong theo mép gần nhất trong ảnh', '<path d="M3 17c5-7 13-7 18 0"/><path d="M12 3v5M9.500 5.500L12 8l2.500-2.500"/><path d="M4 21h16" stroke-dasharray="2 3"/>', ''),
            pic1('data-act', 'flat', 'Duỗi thẳng: đưa bốn cạnh về đường thẳng', '<path d="M3 12h18"/><path d="M6 7c4-3 8-3 12 0M6 17c4 3 8 3 12 0" stroke-dasharray="2 3"/>', '')]) + '</div>' +
        '<div class="bg3-row" data-for="surface">' + group('Xem, chỉnh', [
            pic1('data-out', 'grid', 'Xem và chỉnh lưới: số ô, độ rõ', '<path d="M4 4h16v16H4zM4 9.300h16M4 14.700h16M9.300 4v16M14.700 4v16"/>'),
            pic1('data-out', 'frame', 'Xem và chỉnh khung mockup: dáng khung, tỉ lệ, logo xem thử', '<path d="M3 7V3h4M17 3h4v4M21 17v4h-4M7 21H3v-4"/><rect x="7" y="7" width="10" height="10" rx="1.500"/><path d="M7.500 15l3-3 2 2 1.500-1.500 2.500 2.500"/>')]) + '</div>' +
        '<div class="bg3-row" data-for="surface" data-frame>' + group('Khung', [
            pic1('data-form', 'full', 'Khung vuông góc', '<path d="M4 5h16v14H4z"/>'), pic1('data-form', 'round', 'Khung bo góc', '<rect x="4" y="5" width="16" height="14" rx="5"/>'), pic1('data-form', 'oval', 'Khung tròn hoặc bầu dục', '<ellipse cx="12" cy="12" rx="8.500" ry="7.500"/>')]) + '</div>' +
        '<div class="bg3-row" data-for="surface" data-frame>' + group('Tỉ lệ', [
            pic1('data-fit', '0', 'Kín: phủ kín tấm lưới', '<path d="M9 4H4v5M15 4h5v5M20 15v5h-5M9 20H4v-5M4 4l5 5M20 4l-5 5M20 20l-5-5M4 20l5-5"/>'), pic1('data-fit', '1', 'Vuông 1:1', '<path d="M6 6h12v12H6z"/>'), pic1('data-fit', '1.5', 'Ngang 3:2', '<path d="M3.500 6.300h17v11.400h-17z"/>'), pic1('data-fit', String(16 / 9), 'Ngang rộng 16:9', '<path d="M2 7h20v10H2z"/><path d="M10.500 10v4l3.500-2z"/>')]) + '</div>' +
        '<div class="bg3-art" data-for="surface" data-frame><canvas width="124" height="120" title="Ruột Smart Object: tờ phẳng, nhìn thẳng"></canvas><div><div class="bg3-chips">' + [
            pic1('data-act', 'art', 'Chọn ảnh hoặc logo đặt vào khung', '<rect x="3" y="5" width="14" height="14" rx="2"/><path d="M4 16l4-4 3 3 2-2 4 4"/><path d="M20 3v6M17 6h6"/>', ''),
            pic1('data-act', 'turn', 'Xoay ruột khung 90 độ, hình trên ảnh giữ nguyên', '<rect x="3" y="11" width="10" height="10" rx="1.500"/><path d="M11 5h4a5 5 0 0 1 5 5v5M17 12.500l3 3 3-3"/>', ''),
            pic1('data-pic', 'cover', 'Lấp đầy: bật thì ảnh phủ kín khung, tắt thì thấy trọn ảnh, hợp với logo', '<rect x="5" y="7" width="14" height="10" rx="1"/><path d="M12 2v3M12 19v3M2 12h1.500M20.500 12H22M10.500 3.500L12 2l1.500 1.500M10.500 20.500L12 22l1.500-1.500"/>'),
            pic1('data-pic', 'blend', 'Multiply: hoà vào vân và bóng của bề mặt', '<circle cx="9" cy="12" r="6"/><circle cx="15" cy="12" r="6"/><path d="M12 7v10" stroke-dasharray="1.500 2"/>')].join('') + '</div><span class="bg3-file"></span></div></div>' +
        '<div class="bg3-row" data-for="free">' + group('Điểm tụ', [
            pic1('data-points', '1', '1 điểm tụ: nhìn thẳng mặt tiền', '<path d="M4 5l8 7 8-7M4 19l8-7 8 7"/><circle class="dot" cx="12" cy="12" r="2"/>'),
            pic1('data-points', '2', '2 điểm tụ: nhìn vào góc, cạnh đứng thẳng', '<path d="M12 5v14M12 5L3 12l9 7M12 5l9 7-9 7"/><circle class="dot" cx="3" cy="12" r="1.8"/><circle class="dot" cx="21" cy="12" r="1.8"/>'),
            pic1('data-points', '3', '3 điểm tụ: nhìn vào góc, cạnh đứng cũng chụm lại', '<path d="M3 6h18M3 6l9 15 9-15M12 6v15"/><circle class="dot" cx="3" cy="6" r="1.8"/><circle class="dot" cx="21" cy="6" r="1.8"/><circle class="dot" cx="12" cy="21" r="1.8"/>'),
            '<i class="bg3-bar"></i>',
            tint('data-free', 'level', 'Khoá ngang: giữ đường chân trời nằm ngang. Tắt đi thì mỗi góc kéo độc lập hoàn toàn', '<rect x="8" y="10" width="8" height="7" rx="1.500"/><path d="M9.500 10V7.500a2.500 2.500 0 0 1 5 0V10M2 20.500h20"/>', C.line)]) + '</div>' +
        '<div class="bg3-row" data-for="free">' + group('Hiện', [
            tint('data-free', 'x', 'Tia đỏ: chùm tia về điểm tụ đỏ', '<path d="M3 12L21 4M3 12l18-3M3 12h18M3 12l18 3M3 12l18 8"/>', C.rx),
            tint('data-free', 'y', 'Tia xanh: chùm tia về điểm tụ xanh', '<path d="M21 12L3 4M21 12L3 9M21 12H3M21 12L3 15M21 12L3 20"/>', C.rz),
            tint('data-free', 'z', 'Tia đứng: chùm tia theo chiều đứng', '<path d="M12 21L4 3M12 21L9 3M12 21V3M12 21l3-18M12 21l8-18"/>', C.ry),
            tint('data-free', 'face', 'Ô mặt: chia ô trên ba mặt hộp', '<path d="M12 3l8 4.500v9L12 21l-8-4.500v-9zM4 7.500l8 4.500 8-4.500M12 12v9M4 12l8 4.500 8-4.500M8 9.750v9M16 9.750v9"/>', C.walls)]) + '</div>' +
        '<div class="bg3-row" data-for="camera">' + group('Góc nhìn', [
            pic1('data-angle', 'eye', 'Eye Level: ngang tầm mắt, thấy hai bức tường', '<path d="M2 12c5-7.500 15-7.500 20 0-5 7.500-15 7.500-20 0z"/><circle cx="12" cy="12" r="3"/>'),
            pic1('data-angle', 'front', 'Front: nhìn thẳng mặt tiền, một điểm tụ', '<path d="M3 4h18v16H3zM8.500 9h7v6h-7zM3 4l5.500 5M21 4l-5.500 5M3 20l5.500-5M21 20l-5.500-5"/>'),
            pic1('data-angle', 'high', 'High Angle: từ trên nhìn xuống', '<path d="M4 4l10 9M14 13V8M14 13H9M3 20h18"/>'),
            pic1('data-angle', 'bird', 'Bird’s Eye: nhìn từ rất cao', '<path d="M12 2v11M8.500 9.500L12 13l3.500-3.500M12 16l9 3-9 3-9-3z"/>'),
            pic1('data-angle', 'low', 'Low Angle: từ dưới nhìn lên', '<path d="M4 20l10-9M14 11v5M14 11H9M3 4h18"/>'),
            pic1('data-angle', 'iso', 'Isometric: các cạnh song song, không có điểm tụ', '<path d="M12 3l8 4.500v9L12 21l-8-4.500v-9zM4 7.500l8 4.500 8-4.500M12 12v9"/>')]) + '</div>' +
        '<div class="bg3-row" data-for="free box marks">' + group('Khớp ảnh', [
            pic1('data-act', 'auto', 'Tự dò từ ảnh: tìm các cạnh thẳng để đặt sẵn lưới', '<path d="M5 19L16 8M14 6l4 4"/><path d="M19 2v4M17 4h4M8 3v3M6.500 4.500h3M20 14v3M18.500 15.500h3"/>', ''),
            pic1('data-act', 'unpin', 'Bỏ ghim mọi góc, giữ nguyên lưới', '<path d="M9 4h6l-1 6 3 3H7l3-3zM12 13v7M4 4l16 16"/>', '')]) + '</div>' +
        '<div class="bg3-row" data-for="box camera marks">' + group('Hiện', [
            tint('data-show', 'floor', 'Sàn: ô lưới trên sàn', '<path d="M7 8h10l5 11H2zM12 8v11M4.700 13h14.600"/>', C.floor),
            tint('data-show', 'walls', 'Tường: ô lưới trên tường, tường che mắt nhìn sẽ tự ẩn', '<path d="M12 7v10M3 3l9 4 9-4v18l-9-4-9 4zM3 12h18"/>', C.walls),
            tint('data-show', 'ceil', 'Trần: ô lưới trên trần', '<path d="M7 16h10l5-11H2zM12 16V5M4.700 11h14.600"/>', C.ceil),
            tint('data-show', 'rays', 'Tia tụ: chùm đường về các điểm tụ', '<path d="M12 12L3 5M12 12l9-7M12 12L3 19M12 12l9 7M12 12H2M12 12h10"/><circle class="dot" cx="12" cy="12" r="1.8"/>', C.rx)]) + '</div>' +
        '<div class="bg3-row" data-for="box camera marks">' + group('Thêm khối', [
            pic1('data-add', 'box', 'Thêm khối hộp', '<path d="M10 7l7 4v7l-7 4-7-4v-7zM3 11l7 4 7-4M10 15v7M20 2v6M17 5h6"/>', ''),
            pic1('data-add', 'post', 'Thêm trụ tròn', '<ellipse cx="9" cy="8" rx="6" ry="2.500"/><path d="M3 8v11c0 1.400 2.700 2.500 6 2.500s6-1.100 6-2.500V8M20 2v6M17 5h6"/>', ''),
            pic1('data-add', 'man', 'Thêm người cao 1,7 m để so tỉ lệ', '<circle cx="9" cy="6" r="2.800"/><path d="M9 9v7M9 16l-3.500 6M9 16l3.500 6M4 12.500h10M20 2v6M17 5h6"/>', '')]) + '</div>' +
        '<div class="bg3-pick" hidden><span></span>' + pic1('data-act', 'twin', 'Nhân đôi khối', '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>', '') + pic1('data-act', 'drop', 'Xoá khối (Delete)', '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>', '') + '</div>' +
        slide('mm', 'Tiêu cự', 'Đổi ống kính, cỡ lưới trên ảnh giữ nguyên') + slide('eye', 'Tầm mắt', 'Máy cao bao nhiêu so với sàn. Định luôn tỉ lệ mét của cả lưới') + slide('cell', 'Ô lưới', 'Cạnh một ô') + slide('op', 'Độ rõ', 'Độ rõ của lưới') +
        slide('pad', 'Lề', 'Khoảng cách từ khung tới mép tấm lưới') + slide('cols', 'Ô ngang', 'Số ô theo chiều ngang') + slide('rows', 'Ô dọc', 'Số ô theo chiều dọc') + slide('wrapU', 'Ôm ngang', 'Ô hẹp dần về mép trái, phải như quấn quanh trụ đứng') + slide('wrapV', 'Ôm dọc', 'Ô hẹp dần về mép trên, dưới như quấn quanh trụ nằm') +
        '<details class="bg3-det"' + (BIG ? ' open' : '') + '><summary>Kích thước và ống kính</summary>' + slide('w', 'Rộng', 'Bề rộng phòng') + slide('d', 'Sâu', 'Chiều sâu phòng') + slide('h', 'Cao', 'Chiều cao phòng') + slide('bend', 'Độ cong', 'Cong như ống kính góc rộng, mắt cá') + slide('roll', 'Nghiêng', 'Nghiêng máy (Dutch Angle)') + slide('rays', 'Số tia', 'Số đường mỗi điểm tụ') +
        '<div class="bg3-row">' + group('Gióng', [
            tint('data-flag', 'plumb', 'Giữ nét đứng: cạnh đứng luôn thẳng đứng như ống kính shift', '<path d="M12 2v13M9.500 15h5L12 21zM5 3v18M19 3v18"/>', C.top),
            tint('data-flag', 'horizon', 'Chân trời: vẽ đường chân trời', '<path d="M2 15h20M6.500 15a5.500 5.500 0 0 1 11 0M12 4v2.500M4.500 8l1.700 1.500M19.500 8l-1.700 1.500M7 19h10"/>', C.line)]) + '</div></details>' +
        '<div class="bg3-end"><button type="button" class="bg3-go" data-act="go" title="Vẽ các đường lưới để căn theo">Vẽ lưới vào ảnh</button><button type="button" class="bg3-go bg3-mock" data-act="mock" title="Tạo Smart Object ôm theo mặt cong, ruột là tờ phẳng để đặt logo">Tạo khung mockup</button></div>' +
        '<div class="bg3-end bg3-extra"><button type="button" class="bg3-more bg3-wide" data-act="solid" title="Vẽ khung này thành hình vector đặc, không có ruột để thay">Tạo hình vector</button><button type="button" class="bg3-more bg3-wide bg3-old" data-act="add" title="Vẽ thêm một lưới mới, giữ lưới cũ">Vẽ thêm lưới</button><button type="button" class="bg3-more bg3-wide bg3-old" data-act="pull" title="Đưa lưới trong ảnh ra đây để sửa">Lấy lại lưới</button></div></div>';

    var $ = function (q) { return root.querySelector(q); }, all = function (q) { return Array.prototype.slice.call(root.querySelectorAll(q)); };
    var canvas = $('.bg3-canvas'), stage = $('.bg3-stage'), ctx = canvas.getContext('2d'), note = $('.bg3-note'), badge = $('.bg3-badge'), ball = $('.bg3-ball');
    var s = null, op = 70, photo = false, img = null, map = null, back = [], host = null, asked = 0, me = Math.random().toString(36).slice(2);
    var view = { z: 0, x: 0, y: 0 }, px = { w: 0, h: 0, k: 1 }, drag = null, hover = '', picked = -1, space = false, moveTool = false, snapOn = true, snapAt = null, aim = null, queued = false;

    /* ---------- Trạng thái ---------- */
    function parseState(text) {
        try { var o = JSON.parse(text); if (o && o.s && o.s.quad) o = { op: o.op, s: oldGrid(o.s) }; return G.valid(o.s) && (o.s.mode !== 'free' || F.valid(freeOf(o.s))) && (o.s.mode !== 'surface' || (M.valid(sheetOf(o.s)) && (!o.s.sheet.frame || K.valid(o.s.sheet.frame)))) ? { s: o.s, op: Math.max(10, Math.min(100, +o.op || 70)) } : null; } catch (e) { return null; }
    }
    // Kiểu Tự do giữ hình riêng trong s.free; tỉ lệ ảnh và độ cong dùng chung với cả lưới
    function freeOf(q) { var o = Object.assign({}, q.free); o.aspect = q.aspect; o.bend = q.bend; return o; }
    function withFree(t) { if (!t) return null; var n = G.copy(s); n.bend = t.bend; n.free = F.copy(t); delete n.free.aspect; delete n.free.bend; return n; }
    function isFree() { return s.mode === 'free'; }
    function sheetOf(q) { var o = Object.assign({}, q.sheet); o.aspect = q.aspect; return o; }
    function withSheet(t) { if (!t) return null; var n = G.copy(s); n.sheet = M.copy(t); delete n.sheet.aspect; return n; }
    function isSheet() { return s.mode === 'surface'; }
    function frame() { return isSheet() && s.sheet.frame && s.sheet.frame.on ? s.sheet.frame : null; }
    function setFrame(o) { var n = G.copy(s); n.sheet.frame = Object.assign(n.sheet.frame || K.create(), o); change(n); }
    function shaped(t) { if (s.sheet && s.sheet.frame) t.frame = s.sheet.frame; return t; }
    function fresh(aspect, points) { var n = G.create(aspect), t = F.settle(F.create(aspect, points), -1); n.mode = 'free'; n.angle = ''; n.free = F.copy(t); n.free.level = false; return n; }     // Tự do: góc nào kéo góc đó, ai cần thì bật Khoá ngang
    // Lưới vẽ bằng bản đầu tiên (v1) chính là kiểu Tự do
    function oldGrid(q) { var n = G.create(q.aspect); n.mode = 'free'; n.angle = ''; n.bend = { straight: 0, wide: 62, fisheye: 100 }[q.lens] || 0; n.free = { quad: q.quad, height: q.height, points: q.points, level: q.level !== false, density: q.density, show: { x: !!q.show.x, y: !!q.show.y, z: !!q.show.z, face: false } }; return n; }
    function load() { var o = null; try { o = parseState(localStorage.getItem(KEY)); } catch (e) { /* không đọc được bộ nhớ */ } if (o) { s = o.s; op = o.op; } else s = fresh(1.5); }
    function save(quiet) { var t = JSON.stringify({ s: s, op: op }); try { localStorage.setItem(KEY, t); } catch (e) { /* bộ nhớ đầy */ } if (!quiet) tellOther({ t: 'state', data: t }); }
    function remember() { var t = JSON.stringify(s); if (back[back.length - 1] === t) return; back.push(t); if (back.length > 60) back.shift(); }
    function use(n) { if (!n) return false; s = n; if (picked >= s.items.length) picked = -1; return true; }
    function change(n) { if (!n) return false; remember(); use(n); save(); paint(); return true; }
    function undo() { if (!back.length) return; use(JSON.parse(back.pop())); save(); paint(); }
    function tell(text, bad) { if (window.scctlmFotoStatus) window.scctlmFotoStatus(text, !!bad); }

    /* ---------- Toạ độ ---------- */
    function base() { return Math.min(px.w / s.aspect, px.h); }
    function toPx(p) { return [px.w / 2 + view.x + p[0] * px.k, px.h / 2 + view.y + p[1] * px.k]; }
    function mouse(e) { var r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
    function fromPx(m) { return [(m[0] - px.w / 2 - view.x) / px.k, (m[1] - px.h / 2 - view.y) / px.k]; }
    function fitView() { view = { z: isFree() ? BIG ? 0.7 : 0.72 : BIG ? 0.84 : 0.9, x: 0, y: 0 }; }
    function zoom(k, m) {
        var p = fromPx(m), z = Math.max(0.25, Math.min(12, view.z * k)); view.z = z; px.k = base() * z;
        view.x = m[0] - px.w / 2 - p[0] * px.k; view.y = m[1] - px.h / 2 - p[1] * px.k; draw();
    }

    /* ---------- Vẽ xem trước ---------- */
    function draw() { if (queued) return; queued = true; requestAnimationFrame(function () { queued = false; render(); }); }
    function path(pts) { ctx.beginPath(); pts.forEach(function (p, i) { var q = toPx(p); if (i) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]); }); ctx.stroke(); }
    function dot(p, r, fill, ring) { var q = toPx(p); ctx.beginPath(); ctx.arc(q[0], q[1], r, 0, 7); ctx.fillStyle = fill; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = ring; ctx.stroke(); }
    function twice(list, color, w) { ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(0,0,0,.5)'; ctx.lineWidth = w + 2; list.forEach(path); ctx.strokeStyle = color; ctx.lineWidth = w; list.forEach(path); }
    function render() {
        var w = stage.clientWidth, h = BIG ? stage.clientHeight : Math.round(Math.max(210, Math.min(w / s.aspect * 0.9 + 34, 460))), dpr = window.devicePixelRatio || 1;
        if (!w || !h) return;
        if (!BIG && stage.style.height !== h + 'px') stage.style.height = h + 'px';
        if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
        if (!view.z) fitView();
        px.w = w; px.h = h; px.k = base() * view.z;
        var free = isFree(), b = free || isSheet() ? null : G.build(s), tl = toPx([-s.aspect / 2, -0.5]), fw = s.aspect * px.k, fh = px.k;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
        ctx.fillStyle = '#262626'; ctx.fillRect(tl[0], tl[1], fw, fh);
        if (photo && img) ctx.drawImage(img, tl[0], tl[1], fw, fh);
        if (isSheet()) { renderSheet(tl, fw, fh); return; }
        if (free) { renderFree(tl, fw, fh); return; }
        ctx.globalAlpha = 0.22; ctx.lineWidth = 1; ctx.strokeStyle = '#fff'; b.room.forEach(path); ctx.globalAlpha = 1;                    // phần khung phòng tràn ra ngoài ảnh
        ctx.save(); ctx.beginPath(); ctx.rect(tl[0], tl[1], fw, fh); ctx.clip();
        // Trên ảnh thật, nét màu cần một viền tối mảnh mới nổi ở cả vùng sáng lẫn vùng tối
        if (photo && img) { ctx.globalAlpha = op / 100 * 0.45; ctx.lineWidth = BIG ? 3 : 2.25; ctx.strokeStyle = '#000'; ['ceil', 'walls', 'floor'].forEach(function (k) { b[k].forEach(path); }); }
        ctx.lineWidth = BIG ? 1.25 : 1; ctx.globalAlpha = op / 100 * 0.6; ['rx', 'ry', 'rz'].forEach(function (k) { ctx.strokeStyle = C[k]; b[k].forEach(path); });
        ctx.globalAlpha = op / 100; ['ceil', 'walls', 'floor'].forEach(function (k) { ctx.strokeStyle = C[k]; b[k].forEach(path); });
        ctx.globalAlpha = 1;
        b.horizon.forEach(function (l) { ctx.setLineDash([5, 4]); ctx.lineWidth = 1.25; ctx.strokeStyle = 'rgba(0,0,0,.6)'; path(l); ctx.lineDashOffset = 4.5; ctx.strokeStyle = '#fff'; path(l); ctx.setLineDash([]); ctx.lineDashOffset = 0; });
        twice(b.room, C.line, 1.25);
        b.items.forEach(function (l, i) { twice(l, i === picked ? '#fff' : hover === 'i' + i ? '#ffc2b3' : C.items, 1.75); });
        ctx.restore();
        ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.strokeRect(tl[0] - 0.5, tl[1] - 0.5, fw + 1, fh + 1);
        handles().forEach(function (q) {
            var hot = hover === q.id, r = (q.small ? 3.5 : 5) + (hot ? 2 : 0);
            if (q.pin) { dot(q.p, r + 0.5, q.color, '#fff'); return; }
            dot(q.p, r, hot ? q.color : '#181818', q.color);
        });
        if (s.mode === 'marks') { s.marks.forEach(function (l, i) { twice([l], i < 2 ? C.rx : C.rz, 2.5); }); handles().filter(function (q) { return q.id.charAt(0) === 'm'; }).forEach(function (q) { dot(q.p, hover === q.id ? 7 : 5, '#181818', q.color); }); }
        if (snapAt) { var a = toPx(snapAt); ctx.lineWidth = 1.5; ctx.strokeStyle = '#fff'; ctx.strokeRect(a[0] - 9, a[1] - 9, 18, 18); }
        paintBall(); paintNote(b.eye[1]);
    }
    function renderFree(tl, fw, fh) {
        // Tia toả ra cả vùng ngoài ảnh (mờ hơn) để thấy và kéo được điểm tụ nằm ngoài khung
        var t = freeOf(s), pad = Math.max(1, Math.min(4, Math.max(px.w / fw, px.h / fh))), b = F.build(t, pad), dark = photo && img, list = [['z', C.ry], ['y', C.rz], ['x', C.rx]];
        function rays(alpha) { ctx.globalAlpha = op / 100 * alpha; ctx.lineWidth = BIG ? 1.25 : 1; list.forEach(function (k) { ctx.strokeStyle = k[1]; b[k[0]].forEach(path); }); ctx.globalAlpha = 1; }
        ctx.save(); ctx.beginPath(); ctx.rect(0, 0, px.w, px.h); ctx.rect(tl[0], tl[1], fw, fh); ctx.clip('evenodd'); rays(0.35); ctx.restore();
        ctx.save(); ctx.beginPath(); ctx.rect(tl[0], tl[1], fw, fh); ctx.clip();
        if (dark) { ctx.globalAlpha = op / 100 * 0.35; ctx.lineWidth = BIG ? 3 : 2.25; ctx.strokeStyle = '#000'; list.forEach(function (k) { b[k[0]].forEach(path); }); ctx.globalAlpha = 1; }
        rays(1); ctx.restore();
        if (aim && !drag) F.through(t, aim).forEach(function (l, i) { if (l) twice([l], i ? C.rz : C.rx, 1.5); });
        if (b.horizon && s.show.horizon) { ctx.setLineDash([5, 4]); ctx.lineWidth = 1.25; ctx.strokeStyle = 'rgba(0,0,0,.6)'; path(b.horizon); ctx.lineDashOffset = 4.5; ctx.strokeStyle = '#fff'; path(b.horizon); ctx.setLineDash([]); ctx.lineDashOffset = 0; }
        twice(b.face, C.walls, 1); twice(b.low, 'rgba(255,255,255,.75)', 1.25); twice(b.top, C.line, 2);
        ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.strokeRect(tl[0] - 0.5, tl[1] - 0.5, fw + 1, fh + 1);
        handles().forEach(function (q) {
            var hot = hover === q.id, v = q.id.charAt(0) === 'v', at = q.edge || q.p;
            if (q.id.charAt(0) === 'b') { dot(at, hot ? 5.5 : 3, hot ? '#fff' : 'rgba(255,255,255,.85)', '#181818'); return; }
            dot(at, (v ? 6 : q.small ? 3.5 : 5) + (hot ? 2 : 0), v || hot ? q.color : '#181818', v ? '#fff' : q.color);
            if (q.edge) { var a = toPx(q.edge), c = toPx(q.p), n = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, x = (c[0] - a[0]) / n, y = (c[1] - a[1]) / n; ctx.beginPath(); ctx.moveTo(a[0] + x * 18, a[1] + y * 18); ctx.lineTo(a[0] + x * 11 - y * 5, a[1] + y * 11 + x * 5); ctx.lineTo(a[0] + x * 11 + y * 5, a[1] + y * 11 - x * 5); ctx.fillStyle = q.color; ctx.fill(); }
        });
        if (snapAt) { var m = toPx(snapAt); ctx.lineWidth = 1.5; ctx.strokeStyle = '#fff'; ctx.strokeRect(m[0] - 9, m[1] - 9, 18, 18); }
        paintNote(0);
    }
    function renderSheet(tl, fw, fh) {
        var b = M.build(sheetOf(s)), lines = b.cols.concat(b.rows), f = frame();
        ctx.lineCap = 'round';
        if (f) { renderFrame(f, tl, fw, fh); lines = []; b.cols = []; b.rows = []; }
        if (photo && img) { ctx.globalAlpha = op / 100 * 0.45; ctx.lineWidth = BIG ? 3 : 2.25; ctx.strokeStyle = '#000'; lines.forEach(path); }
        ctx.globalAlpha = op / 100; ctx.lineWidth = BIG ? 1.25 : 1; ctx.strokeStyle = C.walls; b.cols.forEach(path); ctx.strokeStyle = C.floor; b.rows.forEach(path); ctx.globalAlpha = 1;
        twice(b.frame, C.line, 2);
        ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.strokeRect(tl[0] - 0.5, tl[1] - 0.5, fw + 1, fh + 1);
        handles().forEach(function (q) { var hot = hover === q.id; dot(q.p, (q.id.charAt(0) === 'e' ? 4 : 5) + (hot ? 2 : 0), hot ? q.color : '#181818', q.color); });
        if (snapAt) { var m = toPx(snapAt); ctx.lineWidth = 1.5; ctx.strokeStyle = '#fff'; ctx.strokeRect(m[0] - 9, m[1] - 9, 18, 18); }
        paintNote(0);
    }
    /* ---------- Khung mockup ---------- */
    var pic = null, artData = '', artFile = '', artName = '', flat = document.createElement('canvas'), flatKey = '';
    // Ruột khung: tờ phẳng, nhìn thẳng. Chưa có ảnh thì là tờ mẫu.
    function paper(f, ratio) {
        var key = [ratio.toFixed(4), f.cover, artData.length, artData.slice(-40)].join(), g, W, H, z, i, j; if (key === flatKey) return flat; flatKey = key;
        W = flat.width = Math.round(ratio >= 1 ? 900 : 900 * ratio); H = flat.height = Math.max(1, Math.round(W / ratio)); g = flat.getContext('2d'); g.clearRect(0, 0, W, H);
        if (pic) { z = Math[f.cover ? 'max' : 'min'](W / pic.width, H / pic.height); g.drawImage(pic, (W - pic.width * z) / 2, (H - pic.height * z) / 2, pic.width * z, pic.height * z); return flat; }
        z = Math.min(W, H) / 6; g.fillStyle = '#f4f4f2'; g.fillRect(0, 0, W, H); g.fillStyle = '#dfe3e6';
        for (j = 0; j * z < H; j++) for (i = j % 2; i * z < W; i += 2) g.fillRect(i * z, j * z, z, z);
        g.strokeStyle = '#64d5f0'; g.lineWidth = z / 8; g.strokeRect(z / 16, z / 16, W - z / 8, H - z / 8);
        g.fillStyle = '#1f1e1d'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 ' + Math.min(z * 1.1, W / 7) + 'px "Segoe UI", Arial, sans-serif'; g.fillText('LOGO, ẢNH', W / 2, H / 2); return flat;
    }
    function renderFrame(f, tl, fw, fh) {
        var t = sheetOf(s), r = K.region(t), art = paper(f, r.ratio), o = K.outline(t, 1), th = $('.bg3-art canvas'), g = th.getContext('2d'), z;
        function at(x, y) { return toPx([x - s.aspect / 2, y - 0.5]); }
        function trace() { ctx.beginPath(); o.forEach(function (p, i) { var n = o[(i + 1) % o.length], a = at(p[0], p[1]), b = at(p[4], p[5]), c = at(n[2], n[3]), d = at(n[0], n[1]); if (!i) ctx.moveTo(a[0], a[1]); ctx.bezierCurveTo(b[0], b[1], c[0], c[1], d[0], d[1]); }); ctx.closePath(); }
        ctx.save(); trace(); ctx.clip(); if (f.blend === 'multiply') ctx.globalCompositeOperation = 'multiply'; K.draw(ctx, t, art, toPx, drag ? 10 : 20); ctx.restore();
        ctx.save(); trace(); ctx.lineWidth = 1.5; ctx.setLineDash([5, 4]); ctx.strokeStyle = C.walls; ctx.stroke(); ctx.restore();
        $('.bg3-file').textContent = pic ? artName || 'Ảnh đã chọn' : 'Chưa chọn ảnh, logo';
        z = Math.min(th.width / art.width, th.height / art.height); g.clearRect(0, 0, th.width, th.height); g.drawImage(art, (th.width - art.width * z) / 2, (th.height - art.height * z) / 2, art.width * z, art.height * z);
    }
    // Photoshop cần file thật: cất bản gốc của ảnh vào thư mục riêng của SCCTLM_Foto
    function keepFile(data) {
        try {
            var m = /^data:image\/(png|jpeg|webp|svg\+xml);base64,(.+)$/.exec(data), dir = cs.getSystemPath(window.SystemPath.USER_DATA).replace(/\\/g, '/') + '/SCCTLM_Foto', path; if (!m) return '';
            window.cep.fs.makedir(dir); path = dir + '/mockup-' + Date.now() + '.' + { png: 'png', jpeg: 'jpg', webp: 'webp', 'svg+xml': 'svg' }[m[1]];
            return window.cep.fs.writeFile(path, m[2], window.cep.encoding.Base64).err ? '' : path;
        } catch (e) { return ''; }
    }
    function usePic(data, silent, path, name) {
        var im = new Image(); im.onerror = function () { tell('Không đọc được ảnh này. Hãy dùng PNG, JPG, WEBP hoặc SVG.', true); };
        im.onload = function () { // ảnh nhỏ gọn để xem trước, có vẽ lại nên SVG cũng dùng được
            var w = im.naturalWidth || 800, h = im.naturalHeight || 800, k = Math.min(1, 900 / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
            artName = name || ''; pic = c; artData = data; artFile = silent ? path || '' : keepFile(data); draw(); if (!silent) { try { tellOther({ t: 'art', data: c.toDataURL('image/png'), path: artFile, name: artName }); } catch (e) { /* cửa sổ kia không có ảnh thử */ } }
        }; im.src = data;
    }
    function pickArt(file) { if (!file) return; var r = new FileReader(); r.onload = function () { usePic(String(r.result), false, '', file.name); }; r.readAsDataURL(file); }
    var chooser = document.createElement('input'); chooser.type = 'file'; chooser.accept = 'image/png,image/jpeg,image/webp,image/svg+xml'; chooser.hidden = true; root.appendChild(chooser);
    chooser.addEventListener('change', function () { pickArt(chooser.files[0]); chooser.value = ''; });
    function sheetHandles() {
        var t = sheetOf(s), b = M.build(t, 2);
        return b.mids.map(function (p, i) { return { id: 'e' + i, p: p, color: C.foot }; }).concat(b.corners.map(function (p, i) { return { id: 'c' + i, p: p, color: C.top }; }));
    }
    function freeHandles() {
        var t = freeOf(s), b = F.build(t, 1), o = [];
        b.bends.forEach(function (p, i) { o.push({ id: 'b' + i, p: p }); });
        b.feet.forEach(function (p, i) { o.push({ id: 'f' + i, p: p, color: C.foot, small: i !== 2 }); });
        b.corners.forEach(function (p, i) { o.push({ id: 'c' + i, p: p, color: C.top }); });
        [[b.v2, 'v2', C.rz], [b.v1, 'v1', C.rx]].forEach(function (v) {
            if (!v[0]) return; var a = toPx(v[0]), m = 22, x = Math.max(m, Math.min(px.w - m, a[0])), y = Math.max(m, Math.min(px.h - m, a[1]));
            o.push({ id: v[1], p: v[0], color: v[2], edge: x !== a[0] || y !== a[1] ? fromPx([x, y]) : null });      // ngoài màn hình: ghé vào mép, có mũi tên chỉ hướng
        });
        return o;
    }
    // Các điểm kéo được. Nằm sau cùng = ưu tiên bấm trúng trước
    function handles() {
        if (isFree()) return freeHandles(); if (isSheet()) return sheetHandles();
        var o = [], g = G.camera(s);
        function eight(at, id, small) { for (var i = 0; i < 8; i++) if (at[i]) o.push({ id: id + i, p: at[i], color: i > 3 ? C.top : C.foot, small: small, pin: id === 'c' && s.mode === 'box' && !!s.pins[i] }); }
        if (s.mode !== 'marks') eight(G.corners(s), 'c', s.mode === 'camera');
        else s.marks.forEach(function (l, i) { l.forEach(function (p, j) { o.push({ id: 'm' + i + j, p: p, color: i < 2 ? C.rx : C.rz }); }); });
        var it = s.items[picked];
        if (it && it.k === 'man') { var t = G.spot(s, g, [it.x, it.h, it.z]); if (t) o.push({ id: 'k4', p: t, color: C.top }); }
        else if (it) eight([0, 1, 2, 3, 4, 5, 6, 7].map(function (i) { return G.spot(s, g, blockCorner(it, i)); }), 'k', true);
        return o;
    }
    var SIGN = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    function blockCorner(it, i) { return [it.x + SIGN[i % 4][0] * it.w / 2, i > 3 ? it.h : 0, it.z + SIGN[i % 4][1] * it.d / 2]; }
    function pick(m) {
        var best = '', d = HIT, p = fromPx(m), i;
        handles().forEach(function (q) { var a = toPx(q.edge || q.p), r = Math.hypot(a[0] - m[0], a[1] - m[1]) + (q.id.charAt(0) === 'b' ? 5 : 0); if (r <= d) { d = r; best = q.id; } });
        if (best) return best;
        if (isFree()) return F.inside(freeOf(s), p) || overGrid(m) ? 'move' : '';
        if (isSheet()) return M.inside(sheetOf(s), p) ? 'move' : '';
        for (i = s.items.length - 1; i >= 0; i--) if (G.inside(G.outline(s, s.items[i]), p)) return 'i' + i;
        return overGrid(m) ? 'move' : '';
    }
    function num(v, d) { return v.toFixed(d).replace('.', ','); }
    function paintNote(eye) {
        if (isSheet()) {
            if (frame()) { var c = K.content(sheetOf(s), host ? host.h : 1000); badge.textContent = 'Ruột phẳng ' + c.w + ' × ' + c.h; note.textContent = moveTool || space ? toolNote('khung') : 'Kéo góc và chấm vàng cho khung ôm bề mặt. Ruột là tờ phẳng: đặt logo vào, khung tự bẻ cong theo.'; return; }
            badge.textContent = s.sheet.cols + ' × ' + s.sheet.rows + ' ô';
            note.textContent = moveTool || space ? toolNote('lưới') : 'Nhấn vào lưới rồi kéo để dời. Kéo 4 góc xanh vào góc bề mặt, kéo chấm vàng để cạnh cong theo mép. Bấm đúp chấm vàng để duỗi thẳng.';
            return;
        }
        if (isFree()) {
            var t = freeOf(s), g = F.solve(t);
            badge.textContent = t.points + ' điểm tụ' + (g.mm && !s.bend ? ' · ' + Math.round(g.mm) + ' mm' : s.bend ? ' · cong ' + Math.round(s.bend) + '%' : '');
            note.textContent = moveTool || space ? toolNote('lưới') : hover.charAt(0) === 'b' ? 'Kéo ra để uốn cong lưới theo cạnh cong trong ảnh.' : t.points === 3 && !g.third ? 'Kéo hai điểm tụ ra hai bên tâm ảnh để có điểm tụ thứ ba.' : /^[cf]\d/.test(hover) ? 'Giữ Alt rồi kéo để dời riêng góc này, các góc khác đứng yên.' + (hover.charAt(0) === 'f' && t.feet ? ' Bấm đúp để góc dưới về đúng phối cảnh.' : '') : 'Kéo góc hoặc điểm tụ cho khớp ảnh, giữ Alt để dời riêng một góc. Kéo chấm trắng giữa cạnh để uốn cong.';
            return;
        }
        var n = Object.keys(s.pins).length, off = s.mode === 'box' && n > 4 ? G.misfit(s) : 0;
        badge.textContent = s.mm >= G.PARALLEL ? 'Isometric' : Math.round(s.mm) + ' mm · mắt ' + num(eye, 1) + ' m';
        note.textContent = moveTool || space ? toolNote('lưới')
            : s.mode === 'camera' ? 'Kéo lưới để dời, kéo ngoài lưới hoặc quả cầu để xoay, kéo góc để đổi cỡ phòng.'
            : s.mode === 'marks' ? 'Đặt 2 vạch đỏ, 2 vạch xanh dọc theo các cạnh trong ảnh. Vạch cùng màu là các cạnh song song ngoài đời.'
            : !n ? 'Kéo từng góc vào góc phòng hoặc đồ vật trong ảnh. Góc đã kéo sẽ được ghim.'
            : off > 0.012 ? 'Các góc đã ghim không cùng nằm trên một hộp vuông vức. Bấm đúp vào góc lệch để bỏ ghim.' : 'Đã ghim ' + n + ' góc, các góc còn lại tự chạy theo. Bấm đúp một góc để bỏ ghim.';
    }

    /* ---------- Bắt dính ---------- */
    function snapPhoto(p, kind, e) {
        snapAt = null;
        if (!snapOn || e.ctrlKey || (e.altKey && !isFree()) || !photo || !map) return p;     // kiểu Tự do: Alt để dời riêng một góc, Ctrl để tắt hút
        var q = P[kind](map, p, SNAP / px.k); if (q) snapAt = q;
        return q || p;
    }
    function snapCell(v, e) { var k = s.cell / 2; return snapOn && !e.altKey && !e.ctrlKey ? Math.round(v / k) * k : v; }

    /* ---------- Chuột ---------- */
    // Nhấn vào lưới rồi kéo là dời lưới. Giữ Space ở đâu cũng là di chuyển hình. Nút Dời: kéo ở đâu cũng dời lưới.
    function overGrid(m) {
        var p = (isFree() ? freeHandles().filter(function (h) { return /^[cf]/.test(h.id); }).map(function (h) { return h.p; }) : G.corners(s).filter(Boolean)).map(toPx).sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
        function side(o, a, b) { return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); }
        function half(l) { var h = []; l.forEach(function (q) { while (h.length > 1 && side(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop(); h.push(q); }); h.pop(); return h; }
        var h = half(p).concat(half(p.slice().reverse())); return h.length > 2 && h.every(function (a, i) { return side(a, h[(i + 1) % h.length], m) >= 0; });
    }
    function toolNote(what) { return space ? 'Kéo để di chuyển hình.' : 'Kéo ở bất kỳ chỗ nào để dời ' + what + '.'; }
    function cursor() { canvas.style.cursor = drag ? 'grabbing' : space ? 'grab' : moveTool || hover === 'move' ? 'move' : hover ? 'grab' : 'default'; }

    canvas.addEventListener('pointerdown', function (e) {
        if (drag || e.button > 2) return; e.preventDefault(); canvas.focus();
        var m = mouse(e), k = e.button ? 'view' : space ? 'view' : moveTool ? 'move' : pick(m), p = fromPx(m), it;
        if (!k) k = s.mode === 'camera' ? 'turn' : 'view'; aim = null;
        var depth = back.length; if (k !== 'view') remember();
        drag = { k: k, m: m, p: p, moved: false, id: e.pointerId, added: back.length > depth };
        if (k.charAt(0) === 'i') { picked = +k.slice(1); it = s.items[picked]; var f = G.onFloor(s, p); drag.from = f && [it.x - f[0], it.z - f[1]]; paint(); }
        if (/^[ckfvbe]\d/.test(k)) { var h = handles().filter(function (q) { return q.id === k; })[0]; drag.off = [h.p[0] - p[0], h.p[1] - p[1]]; }
        if (k.charAt(0) === 'k') { it = s.items[picked]; var opp = blockCorner(it, (+k.slice(1) % 4 + 2) % 4); drag.fix = [opp[0], opp[2]]; }
        if (k.charAt(0) === 'c') drag.from0 = G.copy(s);
        canvas.setPointerCapture(e.pointerId); cursor();
    });
    canvas.addEventListener('pointermove', function (e) {
        var m = mouse(e), k;
        if (!drag) { k = space || moveTool ? '' : pick(m); if (k !== hover) { hover = k; draw(); } if (isFree()) { aim = k || space || moveTool ? null : fromPx(m); draw(); } cursor(); return; }
        if (e.pointerId !== drag.id) return;
        if (!drag.moved && Math.hypot(m[0] - drag.m[0], m[1] - drag.m[1]) < 3) return;
        var first = !drag.moved, p = fromPx(m), dx = m[0] - drag.m[0], dy = m[1] - drag.m[1], n; k = drag.k; drag.moved = true;
        if (k === 'view') { view.x += dx; view.y += dy; }
        else if (isFree()) { n = withFree(dragFree(k, p, e)); }
        else if (isSheet()) { n = withSheet(dragSheet(k, p, e)); }
        else if (k === 'move') { n = G.shift(s, p[0] - drag.p[0], p[1] - drag.p[1]); }
        else if (k === 'turn') { if (first && s.mm >= G.PARALLEL) s = G.copy(s); n = G.turn(s, -dx * 0.006, dy * 0.006); if (n) n.angle = ''; }
        else if (k.charAt(0) === 'c' && s.mode === 'box') n = G.dragCorner(s, +k.slice(1), snapPhoto([p[0] + drag.off[0], p[1] + drag.off[1]], 'corner', e));
        else if (k.charAt(0) === 'c') n = resizeRoom(+k.slice(1), [p[0] + drag.off[0], p[1] + drag.off[1]], e);
        else if (k.charAt(0) === 'm') { n = G.copy(s); n.marks[+k.charAt(1)][+k.charAt(2)] = snapPhoto(p, 'edge', e); s.marks = n.marks; n = G.match(n); drag.bad = !n; }
        else if (k.charAt(0) === 'i') n = moveBlock(p, e);
        else if (k.charAt(0) === 'k') n = resizeBlock(+k.slice(1), [p[0] + drag.off[0], p[1] + drag.off[1]], e);
        use(n); drag.m = m; drag.p = p; paint();
    });
    function dragSheet(k, p, e) {
        var t = sheetOf(s), i = +k.slice(1), to = drag.off && [p[0] + drag.off[0], p[1] + drag.off[1]];
        if (k === 'move') return M.shift(t, p[0] - drag.p[0], p[1] - drag.p[1]);
        return k.charAt(0) === 'c' ? M.moveCorner(t, i, snapPhoto(to, 'corner', e)) : M.moveEdge(t, i, snapPhoto(to, 'edge', e));
    }
    function dragFree(k, p, e) {
        var t = freeOf(s), i = +k.slice(1), to = drag.off && [p[0] + drag.off[0], p[1] + drag.off[1]];
        if (k === 'move') return F.shift(t, p[0] - drag.p[0], p[1] - drag.p[1]);
        if (e.altKey && /^[cf]/.test(k)) return F.moveAlone(t, k.charAt(0) === 'f' ? i + 4 : i, snapPhoto(to, 'corner', e));
        if (k.charAt(0) === 'c') return F.moveCorner(t, i, snapPhoto(to, 'corner', e));
        if (k.charAt(0) === 'f') return F.moveFoot(t, i, snapPhoto(to, 'corner', e));
        if (k.charAt(0) === 'b') return F.bendTo(t, i, snapPhoto(to, 'edge', e));
        return F.moveVanish(t, i, to);
    }
    function resizeRoom(i, p, e) {
        var n = G.copy(s), L = G.LIMITS, f;
        if (i > 3) { f = SIGN[i % 4]; n.room.h = lim(snapCell(G.heightAt(s, f[0] * s.room.w / 2, f[1] * s.room.d / 2, p), e), L.h); return n; }
        // Góc đối diện đứng yên. Tính từ trạng thái lúc bắt đầu kéo vì tâm sàn đổi theo cỡ phòng.
        var b = drag.from0, g = SIGN[i]; f = G.onFloor(b, p); if (!f) return null;
        n = G.copy(b); n.room.w = lim(snapCell(b.room.w / 2 + g[0] * f[0], e), L.w); n.room.d = lim(snapCell(b.room.d / 2 + g[1] * f[1], e), L.d);
        return G.recentre(n, g[0] * (n.room.w - b.room.w) / 2, g[1] * (n.room.d - b.room.d) / 2);
    }
    function moveBlock(p, e) {
        var f = G.onFloor(s, p), n = G.copy(s), it = n.items[picked]; if (!f || !drag.from) return null;
        it.x = Math.max(-30, Math.min(30, snapCell(f[0] + drag.from[0], e))); it.z = Math.max(-30, Math.min(30, snapCell(f[1] + drag.from[1], e))); return n;
    }
    function resizeBlock(i, p, e) {
        var n = G.copy(s), it = n.items[picked], f;
        if (i > 3) { f = it.k === 'man' ? [it.x, 0, it.z] : blockCorner(it, i); it.h = Math.max(0.1, Math.min(20, it.k === 'man' ? G.heightAt(s, f[0], f[2], p) : snapCell(G.heightAt(s, f[0], f[2], p), e))); return n; }
        f = G.onFloor(s, p); if (!f) return null;
        var w = snapCell(f[0] - drag.fix[0], e), d = snapCell(f[1] - drag.fix[1], e);
        if (it.k === 'post') { it.w = it.d = Math.max(0.1, Math.min(20, (Math.abs(w) + Math.abs(d)) / 2)); return n; }
        it.w = Math.max(0.1, Math.min(20, Math.abs(w))); it.d = Math.max(0.1, Math.min(20, Math.abs(d)));
        it.x = drag.fix[0] + (w < 0 ? -1 : 1) * it.w / 2; it.z = drag.fix[1] + (d < 0 ? -1 : 1) * it.d / 2; return n;
    }
    function lim(v, l) { return Math.max(l[0], Math.min(l[1], v)); }
    function release(e) {
        if (!drag || e.pointerId !== drag.id) return; var d = drag; drag = null; snapAt = null;
        if (!d.moved && d.added) back.pop();
        if (!d.moved && (d.k === 'turn' || d.k === 'view' || d.k === 'move') && !e.button && picked >= 0) picked = -1;
        if (d.bad) tell('Hai vạch cùng màu phải nằm trên hai cạnh song song ngoài đời. Lưới giữ góc trước đó.', true);
        if (d.moved && d.k !== 'view') save();
        hover = pick(mouse(e)); cursor(); paint();
    }
    canvas.addEventListener('pointerup', release); canvas.addEventListener('pointercancel', release);
    canvas.addEventListener('pointerleave', function () { if (!drag && (hover || aim)) { hover = ''; aim = null; draw(); } });
    canvas.addEventListener('dblclick', function (e) {
        var k = pick(mouse(e)), i = k.slice(1), n;
        if (k.charAt(0) === 'c' && s.mode === 'box' && s.pins[i]) { n = G.copy(s); delete n.pins[i]; change(n); } else if (isFree() && k.charAt(0) === 'b') { change(put('bend', 0)); } else if (isFree() && k.charAt(0) === 'f') { change(withFree(F.dropFoot(freeOf(s), +k.slice(1)))); } else if (isSheet() && k.charAt(0) === 'e') { change(withSheet(M.straighten(sheetOf(s), +i))); } else if (!k) { fitView(); draw(); }
    });
    canvas.addEventListener('wheel', function (e) {
        e.preventDefault(); var d = Math.max(-120, Math.min(120, e.deltaY || e.deltaX));
        if (!e.altKey || isFree() || isSheet()) { zoom(Math.exp(-d * 0.0016), mouse(e)); return; }
        remember(); use(G.setEye(s, lim(G.camera(s).eye[1] * Math.exp(d * 0.001), [0.1, 60]))); save(); paint();
    }, { passive: false });

    /* ---------- Phím ---------- */
    function typing(t) { return !!(t && t.matches && t.matches('input:not([type=range]),select,textarea,[contenteditable]')); }
    function here() { return BIG || document.activeElement === canvas || stage.matches(':hover'); }
    document.addEventListener('keydown', function (e) {
        if (typing(e.target) || !here() || !canvas.clientWidth) return;
        var cmd = e.ctrlKey || e.metaKey, k = e.key;
        if (e.code === 'Space') { e.preventDefault(); if (!space) { space = true; cursor(); draw(); } return; }
        if (cmd && k.toLowerCase() === 'z') { e.preventDefault(); undo(); return; }
        if ((k === 'Delete' || k === 'Backspace') && picked >= 0) { e.preventDefault(); dropBlock(); return; }
        var step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[k];
        if (step && document.activeElement === canvas) { e.preventDefault(); var by = (e.shiftKey ? 10 : 1) / px.k; change(isSheet() ? withSheet(M.shift(sheetOf(s), step[0] * by, step[1] * by)) : isFree() ? withFree(F.shift(freeOf(s), step[0] * by, step[1] * by)) : G.shift(s, step[0] * by, step[1] * by)); }
    }, true);
    document.addEventListener('keyup', function (e) { if (e.code === 'Space' && space) { e.preventDefault(); space = false; cursor(); draw(); } }, true);
    window.addEventListener('blur', function () { if (space) { space = false; cursor(); draw(); } });
    // CEP đưa phím cho Photoshop nếu không xin trước: chỉ xin khi đang làm việc trên khung lưới
    function askKeys(on) {
        if (!cs || typeof cs.registerKeyEventsInterest !== 'function' || isUxp) return;
        var mac = /Mac/i.test(navigator.platform), list = !on ? [] : (mac ? [49, 51, 117, 123, 124, 125, 126] : [32, 8, 46, 37, 38, 39, 40]).map(function (c) { return { keyCode: c }; });
        if (on) list.push(mac ? { keyCode: 6, metaKey: true } : { keyCode: 90, ctrlKey: true });
        if (on) (mac ? [123, 124, 125, 126] : [37, 38, 39, 40]).forEach(function (c) { list.push({ keyCode: c, shiftKey: true }); });
        try { cs.registerKeyEventsInterest(JSON.stringify(list)); } catch (e) { /* nút bấm vẫn dùng được */ }
    }
    if (BIG) askKeys(true); else { canvas.addEventListener('focus', function () { askKeys(true); }); canvas.addEventListener('blur', function () { askKeys(false); }); }

    /* ---------- Quả cầu trục, cùng cách dùng với Mạc Họa Kỳ Studio: kéo để xoay, bấm đầu trục để nhìn thẳng ---------- */
    var ENDS = [['x', 1, 'X'], ['x', -1, ''], ['y', 1, 'Y'], ['y', -1, '-Y'], ['z', 1, 'Z'], ['z', -1, '']].map(function (a) { return { k: a[0], s: a[1], name: a[2], x: 0, y: 0, z: 0 }; }), ballDrag = null, ballKey = '', ballHot = null;
    function paintBall() {
        var g = G.camera(s), key = [s.yaw, s.pitch, s.roll, s.plumb, ballHot && ballHot.k + ballHot.s].join(); if (key === ballKey) return; ballKey = key;
        var t = s.plumb ? G.camera(Object.assign({}, s, { plumb: false, roll: 0 })) : g;                                             // quả cầu chỉ cho biết hướng, nên vẽ cả độ ngửa cúi
        ENDS.forEach(function (b) { var c = b.k === 'x' ? 0 : b.k === 'y' ? 2 : 1; b.x = 48 + t.m[0][c] * b.s * 33; b.y = 48 + t.m[1][c] * b.s * 33; b.z = -t.m[2][c] * b.s; });
        ball.lastChild.innerHTML = ENDS.slice().sort(function (a, b) { return a.z - b.z; }).map(function (b) {
            var o = (0.62 + 0.19 * (b.z + 1)).toFixed(2), x = b.x.toFixed(1), y = b.y.toFixed(1), hot = ballHot === b ? ' hot' : '';
            return b.s > 0 ? '<g class="ax-' + b.k + hot + '" opacity="' + o + '"><path d="M48 48L' + x + ' ' + y + '"/><circle cx="' + x + '" cy="' + y + '" r="10"/><text x="' + x + '" y="' + (b.y + 4).toFixed(1) + '">' + b.name + '</text></g>'
                : '<g class="neg ax-' + b.k + hot + '" opacity="' + o + '"><circle cx="' + x + '" cy="' + y + '" r="' + (b.name ? 9 : 7.5) + '"/>' + (b.name ? '<text x="' + x + '" y="' + (b.y + 3).toFixed(1) + '">' + b.name + '</text>' : '') + '</g>';
        }).join('');
    }
    function ballAt(e) { var r = ball.getBoundingClientRect(), x = (e.clientX - r.left) * 96 / r.width, y = (e.clientY - r.top) * 96 / r.height; return ENDS.filter(function (b) { return Math.hypot(b.x - x, b.y - y) < 12; }).sort(function (a, b) { return b.z - a.z; })[0] || null; }
    function toCamera() { if (s.mode === 'camera') return; var n = G.copy(s); n.mode = 'camera'; n.pins = {}; s = n; }
    ball.addEventListener('pointerdown', function (e) { if (e.button) return; e.preventDefault(); ball.setPointerCapture(e.pointerId); ballDrag = { x: e.clientX, y: e.clientY, far: 0, at: ballAt(e) }; });
    ball.addEventListener('pointermove', function (e) {
        if (!ballDrag) { var h = ballAt(e); if (h !== ballHot) { ballHot = h; paintBall(); } return; }
        var dx = e.clientX - ballDrag.x, dy = e.clientY - ballDrag.y, was = ballDrag.far; ballDrag.x = e.clientX; ballDrag.y = e.clientY; ballDrag.far += Math.hypot(dx, dy);
        if (ballDrag.far < 4) return; if (was < 4) { remember(); toCamera(); }
        var n = G.turn(s, -dx * 0.012, dy * 0.012); if (n) { n.angle = ''; use(n); } paint();
    });
    ball.addEventListener('pointerleave', function () { if (ballHot) { ballHot = null; paintBall(); } }); ball.addEventListener('pointercancel', function () { ballDrag = null; });
    ball.addEventListener('pointerup', function () {
        var d = ballDrag; ballDrag = null; if (!d) return; if (d.far >= 4) { save(); return; } if (!d.at) return;
        var k = d.at.k, end = d.at.z > 0.995 ? -d.at.s : d.at.s;                                                                     // đầu đang hướng về mình: xem từ phía đối diện
        if (k === 'z') { change(end > 0 ? look(0, 1.48) : G.angle(s, 'low')); if (end < 0) tell('Máy luôn đứng trên sàn nên nhìn từ dưới lên bằng Low Angle.'); return; }
        change(look(k === 'x' ? -end * Math.PI / 2 : end > 0 ? Math.PI : 0, 0));
    });
    function look(yaw, pitch) {
        var n = G.copy(s); n.mode = 'camera'; n.pins = {}; n.angle = ''; n.yaw = yaw; n.roll = 0; n.pitch = pitch; n.mm = Math.min(200, s.mm);
        if (pitch) { n.plumb = false; return G.fit(n); }
        n.plumb = true; n.at = [0, 0.22]; n.dist = 5; return G.setEye(n, 1.6);
    }

    /* ---------- Thanh trượt ---------- */
    var L = G.LIMITS, DEG = 180 / Math.PI;
    var R = {
        mm: { l: L.mm, log: 1, get: function () { return s.mm; }, set: function (v) { return G.setLens(s, Math.round(v)); }, text: function (v) { return v >= G.PARALLEL ? '∞' : Math.round(v) + ' mm'; } },
        eye: { l: L.eye, log: 1, get: function () { return G.camera(s).eye[1]; }, set: function (v) { return G.setEye(s, v); }, text: function (v) { return num(v, 1) + ' m'; } },
        cell: { l: L.cell, step: 0.25, get: function () { return s.cell; }, set: function (v) { return put('cell', v); }, text: function (v) { return num(v, 2) + ' m'; } },
        op: { l: [10, 100], step: 5, get: function () { return op; }, set: function (v) { op = v; return s; }, text: function (v) { return v + '%'; } },
        bend: { l: L.bend, step: 5, get: function () { return s.bend; }, set: function (v) { var n = put('bend', v); return isFree() ? F.valid(freeOf(n)) ? withFree(F.carry(freeOf(s), freeOf(n))) : null : G.sound(n); }, text: function (v) { return v + '%'; } },
        roll: { l: L.roll, step: 1, get: function () { return s.plumb ? 0 : s.roll * DEG; }, set: function (v) { var n = s.plumb ? G.setPlumb(s, false) || G.copy(s) : G.copy(s); n.roll = v / DEG; n.angle = ''; return G.sound(n); }, text: function (v) { return Math.round(v) + '°'; } },
        rays: { l: L.rays, step: 1, get: function () { return isFree() ? s.free.density : s.rays; }, set: function (v) { if (!isFree()) return put('rays', v); var n = G.copy(s); n.free.density = v; return n; }, text: String }
    };
    ['w', 'd', 'h'].forEach(function (k) { R[k] = { l: L[k], step: 0.25, get: function () { return s.room[k]; }, set: function (v) { var n = G.copy(s); n.room[k] = v; return n; }, text: function (v) { return num(v, 1) + ' m'; } }; });
    function sheetSlide(l, step, get, set, text) { return { l: l, step: step, get: function () { return s.sheet ? get(s.sheet) : l[0]; }, set: function (v) { var n = G.copy(s); set(n.sheet, v); return n; }, text: text }; }
    R.cols = sheetSlide(M.LIMITS.cols, 1, function (t) { return t.cols; }, function (t, v) { t.cols = v; }, String);
    R.rows = sheetSlide(M.LIMITS.rows, 1, function (t) { return t.rows; }, function (t, v) { t.rows = v; }, String);
    ['wrapU', 'wrapV'].forEach(function (k, i) { R[k] = sheetSlide(M.LIMITS.wrap, 5, function (t) { return t.wrap[i]; }, function (t, v) { t.wrap[i] = v; }, function (v) { return v + '%'; }); });
    R.pad = sheetSlide(K.PAD, 1, function (t) { return t.frame ? t.frame.pad : 0; }, function (t, v) { t.frame = Object.assign(t.frame || K.create(), { pad: v }); }, function (v) { return v + '%'; });
    function put(k, v) { var n = G.copy(s); n[k] = v; return n; }
    function toSlider(r, v) { v = lim(v, r.l); return 1000 * (r.log ? Math.log(v / r.l[0]) / Math.log(r.l[1] / r.l[0]) : (v - r.l[0]) / (r.l[1] - r.l[0])); }
    function fromSlider(r, t) { var v = r.log ? r.l[0] * Math.pow(r.l[1] / r.l[0], t / 1000) : r.l[0] + (r.l[1] - r.l[0]) * t / 1000; return r.step ? Math.round(v / r.step) * r.step : v; }
    var sliding = '';
    root.addEventListener('input', function (e) {
        var k = e.target.getAttribute('data-range'); if (!k) return; if (sliding !== k) { sliding = k; remember(); }
        use(R[k].set(fromSlider(R[k], +e.target.value))); if (s.mode === 'box' && /^[wdh]$/.test(k)) s.pins = {}; paint();
    });
    root.addEventListener('change', function (e) { if (e.target.getAttribute('data-range')) { sliding = ''; save(); paint(); } });

    /* ---------- Nút ---------- */
    function press(b, on) { b.setAttribute('aria-pressed', String(!!on)); }
    var det = $('.bg3-det');
    function paint() {
        all('[data-set="mode"] button').forEach(function (b) { b.setAttribute('aria-checked', String(s.mode === b.value)); });
        all('[data-for]').forEach(function (b) { b.hidden = b.getAttribute('data-for').split(' ').indexOf(s.mode) < 0; });
        all('[data-angle]').forEach(function (b) { press(b, s.angle === b.getAttribute('data-angle')); });
        all('[data-show]').forEach(function (b) { press(b, s.show[b.getAttribute('data-show')]); });
        var fm = frame();
        if (isSheet()) {
            all('[data-frame]').forEach(function (b) { b.hidden = !fm; }); all('[data-out]').forEach(function (b) { press(b, (b.getAttribute('data-out') === 'frame') === !!fm); });
            if (fm) { all('[data-form]').forEach(function (b) { press(b, fm.shape === b.getAttribute('data-form')); }); all('[data-fit]').forEach(function (b) { press(b, Math.abs(fm.fit - b.getAttribute('data-fit')) < 1e-6); }); press($('[data-pic="cover"]'), fm.cover); press($('[data-pic="blend"]'), fm.blend === 'multiply'); }
        }
        goText();
        var fr = isFree() && s.free;
        ball.style.display = fr || isSheet() ? 'none' : ''; det.hidden = isSheet(); if (isSheet()) all('[data-shape]').forEach(function (b) { press(b, s.sheet.shape === b.getAttribute('data-shape')); }); $('[data-flag="plumb"]').hidden = !!fr; if (fr && !det.free) { det.free = true; det.open = true; } $('.bg3-det summary').textContent = fr ? 'Ống kính và số tia' : 'Kích thước và ống kính';
        if (fr) { all('[data-points]').forEach(function (b) { press(b, fr.points === +b.getAttribute('data-points')); }); all('[data-free]').forEach(function (b) { var k = b.getAttribute('data-free'); press(b, k === 'level' ? fr.level : fr.show[k]); b.disabled = k === 'level' && fr.points === 1; }); }
        press($('[data-flag="plumb"]'), s.plumb); $('[data-flag="plumb"]').disabled = s.mode !== 'camera'; press($('[data-flag="horizon"]'), s.show.horizon);
        Object.keys(R).forEach(function (k) {
            var i = $('[data-range="' + k + '"]'), v = R[k].get(), t = toSlider(R[k], v); if (sliding !== k) i.value = t;
            i.style.setProperty('--fill', t / 10 + '%'); i.parentNode.querySelector('output').textContent = R[k].text(v);
            i.parentNode.hidden = isSheet() ? !(frame() ? s.sheet.shape === 'ball' || s.sheet.wrap[1] ? /^(pad|wrapU|wrapV)$/ : s.sheet.shape === 'tube' || s.sheet.wrap[0] ? /^(pad|wrapU)$/ : /^pad$/ : /^(op|cols|rows|wrapU|wrapV)$/).test(k) : /^(pad|cols|rows|wrapU|wrapV)$/.test(k) || (isFree() && !/^(op|bend|rays)$/.test(k));
            i.disabled = (k === 'mm' || k === 'roll') && s.mode !== 'camera';
        });
        press($('[data-act="photo"]'), photo); press($('[data-act="move"]'), moveTool); press($('[data-act="snap"]'), snapOn); $('[data-act="undo"]').disabled = !back.length;
        $('[data-act="unpin"]').hidden = s.mode !== 'box' || !Object.keys(s.pins).length;
        var it = s.items[picked], bar = $('.bg3-pick'); if (isFree() || isSheet()) it = null; bar.hidden = !it;
        if (it) bar.firstChild.textContent = it.k === 'man' ? 'Người ' + num(it.h, 2) + ' m' : it.k === 'post' ? 'Trụ ⌀ ' + num(it.w, 2) + ' × ' + num(it.h, 2) + ' m' : 'Hộp ' + [it.w, it.d, it.h].map(function (v) { return num(v, 2); }).join(' × ') + ' m';
        draw();
    }
    function dropBlock() { var n = G.copy(s); n.items.splice(picked, 1); picked = -1; change(n); }
    function addBlock(it) {
        if (s.items.length >= 12) { tell('Tối đa 12 khối.', true); return; }
        var n = G.copy(s); n.items.push(it); if (change(n)) { picked = n.items.length - 1; paint(); }
    }
    root.addEventListener('click', function (e) {
        var b = e.target.closest('button'), n; if (!b || b.disabled) return;
        var act = b.getAttribute('data-act'), k;
        if (b.parentNode.getAttribute('data-set') === 'mode') { if (s.mode !== b.value) setMode(b.value); return; }
        if ((k = b.getAttribute('data-shape'))) { change(withSheet(shaped(M.create(s.aspect, k)))); return; }
        if ((k = b.getAttribute('data-out'))) { if ((k === 'frame') !== !!frame()) setFrame({ on: k === 'frame' }); return; }
        if ((k = b.getAttribute('data-form'))) { setFrame({ shape: k }); return; }
        if ((k = b.getAttribute('data-fit'))) { setFrame({ fit: +k }); return; }
        if ((k = b.getAttribute('data-pic'))) { setFrame(k === 'cover' ? { cover: !frame().cover } : { blend: frame().blend === 'multiply' ? 'normal' : 'multiply' }); return; }
        if (act === 'mock') { sendFrame(false); return; }
        if (act === 'art') { chooser.click(); return; }
        if (act === 'turn') { change(withSheet(M.turn(sheetOf(s)))); return; }
        if (act === 'solid') { sendFrame(true); return; }
        if (act === 'go' && frame()) setFrame({ on: false });                   // vẽ gì thì xem đúng thứ đó
        if (act === 'flat') { change(withSheet([0, 1, 2, 3].reduce(M.straighten, sheetOf(s)))); return; }
        if (act === 'hug') { hugEdges(); return; }
        if ((k = +b.getAttribute('data-points'))) { setPoints(k); return; }
        if ((k = b.getAttribute('data-free'))) { var t = freeOf(s); if (k === 'level') { t.level = !t.level; t = F.carry(freeOf(s), F.settle(t, -1)); if (!t) { tell('Hình này nghiêng quá nên không khoá ngang được.', true); return; } } else { t = F.copy(t); t.show[k] = !t.show[k]; } change(withFree(t)); return; }
        if ((k = b.getAttribute('data-angle'))) { change(G.angle(s, k)); return; }
        if ((k = b.getAttribute('data-show'))) { n = G.copy(s); n.show[k] = !n.show[k]; change(n); return; }
        if ((k = b.getAttribute('data-add'))) { addBlock(Object.assign({ k: k, x: 0, z: 0 }, G.NEW[k])); return; }
        if (b.getAttribute('data-flag') === 'horizon') { n = G.copy(s); n.show.horizon = !n.show.horizon; change(n); return; }
        if (b.getAttribute('data-flag') === 'plumb') { if (!change(G.setPlumb(s, !s.plumb))) tell('Góc này quá dốc để giữ nét đứng.', true); return; }
        if (act === 'undo') undo();
        else if (act === 'reset') { if (isSheet()) { n = withSheet(shaped(M.create(s.aspect, s.sheet.shape))); } else if (isFree()) { n = fresh(s.aspect, s.free.points); } else n = G.create(s.aspect); fitView(); picked = -1; change(n); }
        else if (act === 'photo') { if (photo) { photo = false; paint(); } else readPhoto(); }
        else if (act === 'move') { moveTool = !moveTool; cursor(); paint(); }
        else if (act === 'snap') { snapOn = !snapOn; paint(); }
        else if (act === 'view') { fitView(); draw(); }
        else if (act === 'unpin') { n = G.copy(s); n.pins = {}; change(n); }
        else if (act === 'auto') autoMatch();
        else if (act === 'twin') { n = Object.assign({}, s.items[picked]); n.x += n.w + s.cell / 2; addBlock(n); }
        else if (act === 'drop') dropBlock();
        else if (act === 'go') send(false);
        else if (act === 'add') send(true);
        else if (act === 'pull') pull();
        else if (act === 'open') openBig();
    });
    function hugEdges() {
        if (!photo || !map) { readPhoto(false, hugEdges); return; }
        var o = M.hug(sheetOf(s), map); if (!o.moved) { tell('Chưa thấy mép rõ gần các cạnh. Hãy đặt 4 góc sát góc bề mặt rồi bấm lại.', true); return; }
        change(withSheet(o.s)); tell('Đã uốn ' + o.moved + ' cạnh theo mép trong ảnh. Cạnh nào lệch thì kéo chấm vàng.');
    }
    var other = null;
    function setPoints(v) { // nhìn thẳng và nhìn góc cần hai hình hộp khác nhau, mỗi kiểu nhớ hình riêng
        var t = F.copy(freeOf(s)), o; if (t.points === v) return;
        if ((v === 1) !== (t.points === 1)) { o = other && other.aspect === t.aspect ? other : F.create(t.aspect, v); other = { aspect: t.aspect, quad: t.quad, height: t.height }; t.quad = o.quad; t.height = o.height; delete t.feet; }
        t.points = v; t = F.settle(t, -1); if (t && t.feet) t = F.carry(freeOf(s), t); if (!t) { tell('Hình hiện tại không đổi sang kiểu này được. Bấm Đặt lại rồi thử lại.', true); return; } change(withFree(t));
    }
    function setMode(mode) {
        var n = G.copy(s), swap = (mode === 'free') !== isFree(); n.mode = mode; n.pins = {}; n.angle = ''; moveTool = false; aim = null; picked = -1;
        if (mode === 'surface') { if (!n.sheet || !M.valid(sheetOf(n))) n.sheet = withSheet(M.create(s.aspect, 'table')).sheet; change(n); fitView(); draw(); if (!photo) readPhoto(true); return; }
        if (mode === 'free') { if (!n.free) n.free = fresh(s.aspect).free; if (!F.valid(freeOf(n))) n.bend = 0; change(n); fitView(); draw(); return; }
        if (mode !== 'camera' && s.mm >= G.PARALLEL) { n = G.angle(n, 'high'); n.mode = mode; n.angle = ''; }
        if (mode === 'marks') n = G.match(n) || n;
        if (!G.sound(n)) n.bend = 0; change(n); if (swap) { fitView(); draw(); } if (mode !== 'camera' && !photo) readPhoto(true);
    }
    function autoMatch() {
        if (!photo || !map) { readPhoto(false, autoMatch); return; }
        tell('Đang dò các cạnh thẳng trong ảnh...'); document.body.classList.add('is-busy');
        setTimeout(function () {
            var r = null; try { r = P.auto(Object.assign(G.copy(s), { bend: isFree() ? 0 : s.bend }), map, G); } finally { document.body.classList.remove('is-busy'); }
            if (!r || !G.valid(r.s)) { tell('Ảnh này ít cạnh thẳng nên không dò chắc được. Hãy kéo góc và điểm tụ bằng tay.', true); if (s.mode !== 'marks' && !isFree()) setMode('marks'); return; }
            if (isFree()) {
                var v = G.vanishing(r.s), t = F.fromVanish(Object.assign(freeOf(s), { bend: 0 }), v[0], v[1]);
                if (!t) { tell('Dò được góc nhìn nhưng chưa đặt được hộp. Hãy kéo điểm tụ bằng tay.', true); return; }
                change(withFree(t)); tell('Đã đặt hai điểm tụ theo ảnh. Kéo góc hộp vào vật cần khớp, giữ nguyên hoặc chỉnh thêm điểm tụ.'); return;
            }
            change(r.s); tell('Đã đặt 4 vạch theo ảnh, khoảng ' + Math.round(s.mm) + ' mm. Vạch nào lệch thì kéo lại, nhấn vào lưới rồi kéo để dời.');
        }, 30);
    }

    /* ---------- Vẽ vào Photoshop ---------- */
    var LIMIT = { subs: 1500, points: 40000 }, LAST = 'Khung lưới', NAMES = { rx: 'Tia tụ X', ry: 'Tia tụ đứng', rz: 'Tia tụ Y', ceil: 'Trần', walls: 'Tường', floor: 'Sàn' };
    window.scctlmFotoBoxGridSpec = {
        make: function (state, op, doc, replace) {
            var free = state.mode === 'free', sheet = state.mode === 'surface', k = sheet ? M.strokes(sheetOf(state), doc.h) : free ? F.strokes(freeOf(state), doc.h) : G.strokes(state, doc.h), w = Math.max(1, Math.round(Math.max(doc.w, doc.h) / 1500)), parts = [];
            function rgb(hex) { return [1, 3, 5].map(function (i) { return parseInt(hex.substr(i, 2), 16); }); }
            function part(name, subs, hex, width, opacity, dash) { if (subs.length) parts.push({ name: name, subs: subs, rgb: rgb(hex), width: width, opacity: opacity, dash: dash || [] }); }
            if (sheet) { part('Mặt cong, cột', k.cols, C.walls, w, op); part('Mặt cong, hàng', k.rows, C.floor, w, op); part(LAST, k.frame, C.line, w * 2, 100); return { doc: doc.id, width: doc.w, height: doc.h, replace: replace || 0, state: JSON.stringify({ v: 2, op: op, s: state }), parts: parts }; }
            if (free) { part('Tia đứng', k.z, C.ry, w, op); part('Tia xanh', k.y, C.rz, w, op); part('Tia đỏ', k.x, C.rx, w, op); part('Ô mặt hộp', k.face, C.walls, w, op); if (state.show.horizon) part('Đường chân trời', k.horizon, C.line, w * 1.5, 100, [5, 4]); part(LAST, k.box, C.top, w * 2, 100); }
            else ['rx', 'ry', 'rz'].forEach(function (n) { part(NAMES[n], k[n], C[n], w, Math.round(op * 0.6)); });
            if (!free) ['ceil', 'walls', 'floor'].forEach(function (n) { part(NAMES[n], k[n], C[n], w, op); });
            if (!free) { part('Đường chân trời', k.horizon, C.line, w * 1.5, 100, [5, 4]); part('Khối', k.items, C.items, w * 2, 100); part(LAST, k.room, C.line, w * 1.5, 100); }
            return { doc: doc.id, width: doc.w, height: doc.h, replace: replace || 0, state: JSON.stringify({ v: 2, op: op, s: state }), parts: parts };
        },
        // Chốt cuối trước khi sang Photoshop: chỉ số hữu hạn và chữ do panel đặt
        test: function (o) {
            var n = 0, m = o && o.mockup;
            function num(v) { return typeof v === 'number' && isFinite(v); }
            if (m) return num(o.doc) && o.width > 0 && o.height > 0 && typeof m.name === 'string' && typeof m.file === 'string' && !/[\r\n]/.test(m.file) && m.outline.length > 3 && m.outline.length < 100 && m.outline.every(function (q) { return q.length === 6 && q.every(num); }) && m.content.w >= 1 && m.content.h >= 1 && (m.solid || m.mesh.length === 19) &&
                m.mesh.every(function (r) { return r.length === m.mesh.length && r.every(function (q) { return q.length === 2 && q.every(num); }); });
            return !!o && num(o.doc) && num(o.replace) && o.width > 0 && o.height > 0 && typeof o.state === 'string' && o.state.length < 6000 && o.parts.length > 0 && o.parts.length <= 9 && o.parts[o.parts.length - 1].name === LAST && o.parts.every(function (p) {
                return typeof p.name === 'string' && p.rgb.length === 3 && p.rgb.concat(p.dash, [p.width, p.opacity]).every(num) && p.width > 0 && p.subs.length <= LIMIT.subs && p.subs.every(function (l) {
                    n += l.length; return l.length > 1 && n <= LIMIT.points && l.every(function (q) { return q.length === 6 && q.every(num); });
                });
            });
        }
    };
    // Hỏi Photoshop: đang mở ảnh nào, đã có lưới chưa
    function sync(done) {
        if (!cs) { if (done) done(); return; }
        asked = Date.now();
        cs.evalScript('typeof $._ext_BOXGRID==="object"?$._ext_BOXGRID.info():""', function (res) {
            var r = String(res || '').split('|'), was = host, ok = r.length > 4 && +r[1] > 0 && +r[2] > 0;
            host = ok ? { id: +r[0], w: +r[1], h: +r[2], grid: +r[3], state: r.slice(4).join('|') } : null;
            if (host && !drag) { resize(host.w / host.h); if (photo && was && was.id !== host.id) readPhoto(true); }
            if (!drag) paint(); else goText();
            if (done) done();
        });
    }
    function goText() {
        var f = frame(); $('[data-act="go"]').textContent = host && host.grid ? 'Cập nhật lưới' : isSheet() ? 'Vẽ lưới' : 'Vẽ lưới vào ảnh'; $('[data-act="mock"]').hidden = !isSheet(); $('[data-act="solid"]').hidden = !f;
        all('.bg3-old').forEach(function (b) { b.hidden = !!f || !(host && host.grid); }); $('.bg3-extra').hidden = !f && !(host && host.grid);
    }
    function sendFrame(solid) {
        if (!frame()) setFrame({ on: true });
        sync(function () {
            if (!host) { tell('Hãy mở ảnh trong Photoshop trước.', true); return; }
            var t = sheetOf(s), f = t.frame, name = (solid ? 'Hình · ' : 'Khung mockup · ') + K.NAMES[t.shape];
            var spec = { doc: host.id, width: host.w, height: host.h, mockup: { name: name, solid: solid, outline: K.outline(t, host.h), mesh: solid ? [] : K.mesh(t, host.h), content: K.content(t, host.h), masked: f.shape !== 'full', file: artFile, cover: f.cover, blend: f.blend } };
            window.scctlmFotoRunBoxGrid(spec, function (res) { if (res === 'SCCTLM_OK') tell(solid ? 'Đã tạo hình vector theo bề mặt.' : 'Đã tạo ' + name + '. Bấm đúp hình thu nhỏ của layer để mở ruột phẳng, đặt logo vào rồi lưu là xong.'); sync(); });
        });
    }
    function send(extra) {
        var old = host && host.id + 'x' + host.w + 'x' + host.h;
        sync(function () {
            if (!host) { tell('Hãy mở ảnh trong Photoshop trước.', true); return; }
            if (old && old !== host.id + 'x' + host.w + 'x' + host.h) { tell('Photoshop vừa đổi sang ảnh khác. Xem lại lưới rồi bấm lần nữa.', true); return; }
            var update = host.grid && !extra, spec = window.scctlmFotoBoxGridSpec.make(s, op, host, update ? host.grid : 0);
            if (!spec.parts.length || spec.parts[spec.parts.length - 1].name !== LAST) { tell('Khung lưới đang nằm hết ngoài ảnh. Lăn chuột thu nhỏ, rồi kéo lưới vào trong ảnh.', true); return; }
            window.scctlmFotoRunBoxGrid(spec, function (res) {
                if (res === 'SCCTLM_OK') { tell(update ? 'Đã cập nhật lưới.' : 'Đã vẽ lưới vào ảnh. Nhóm lưới đang khoá để không vẽ nhầm lên.'); tellOther({ t: 'drawn' }); }
                sync();
            });
        });
    }
    function pull() {
        sync(function () {
            var o = host && host.grid ? parseState(host.state) : null;
            if (!o) { tell('Không đọc được thông số của lưới trong ảnh. Bấm Cập nhật lưới để thay bằng lưới đang xem.', true); return; }
            remember(); op = o.op; picked = -1; use(o.s); resize(host.w / host.h); save(); paint(); tell('Đã lấy lưới trong ảnh. Sửa xong bấm Cập nhật lưới.');
        });
    }

    /* ---------- Ảnh đang mở ---------- */
    // Đọc qua cep.fs để được phép xem từng điểm ảnh; ảnh nạp thẳng từ file bị trình duyệt cấm đọc
    function source(path) {
        try { var f = window.cep && window.cep.fs.readFile(path, window.cep.encoding.Base64); if (f && !f.err && f.data) return 'data:image/jpeg;base64,' + f.data; } catch (e) { /* dùng đường dẫn */ }
        return path.charAt(0) === '/' ? path : 'file:///' + encodeURI(path.replace(/\\/g, '/')) + '?' + Date.now();
    }
    function readPhoto(quiet, then) {
        if (!cs) return;
        cs.evalScript('typeof $._ext_PERSPECTIVE==="object"?$._ext_PERSPECTIVE.thumbnail(' + (BIG ? 2000 : 1000) + ',false):""', function (res) {
            var r = String(res || '').split('|'), w = +r[1], h = +r[2];
            if (!(w > 0 && h > 0)) { if (!quiet) tell('Hãy mở ảnh trong Photoshop trước.', true); return; }
            var im = new Image();
            im.onload = function () {
                img = im; photo = true; map = null;
                try {
                    var k = Math.min(1, P.SIDE / Math.max(w, h)), c = document.createElement('canvas'), g; c.width = Math.round(w * k); c.height = Math.round(h * k); g = c.getContext('2d'); g.drawImage(im, 0, 0, c.width, c.height);
                    map = P.read(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
                } catch (e) { map = null; }
                resize(w / h); paint();
                if (then) { if (map) then(); else tell('Không đọc được ảnh để dò. Hãy tự đặt 4 vạch hoặc kéo góc.', true); }
            };
            im.onerror = function () { tell('Không đọc được ảnh từ Photoshop.', true); };
            im.src = source(r[0]);
        });
    }
    function resize(aspect) { // ảnh khác tỉ lệ: giữ góc máy, dời lưới theo khung
        if (Math.abs(aspect - s.aspect) < 1e-3) return;
        var n = G.copy(s), k = aspect / s.aspect; n.aspect = aspect; n.pins = {}; n.at[0] *= k; n.marks.forEach(function (l) { l.forEach(function (p) { p[0] *= k; }); });
        if (n.free) { // giữ hình hộp, co theo khung
            var t = freeOf(n), z = Math.min(1, k); t.height *= z; if (t.feet) t.feet = t.feet.map(function (p) { return [p[0] * z, p[1] * z]; }); t.quad = t.quad.map(function (p) { return [p[0] * z, p[1] * z]; }); t = F.settle(t, -1);
            if (t) { t = F.copy(t); delete t.aspect; delete t.bend; n.free = t; } else n.free = fresh(aspect, n.free.points).free;
        }
        if (n.sheet) { var c = Math.min(1, k); n.sheet.quad = n.sheet.quad.map(function (p) { return [p[0] * c, p[1] * c]; }); if (!M.valid(sheetOf(n))) { var m = shaped(M.create(aspect, n.sheet.shape)); delete m.aspect; n.sheet = m; } }
        s = n.angle ? G.angle(n, n.angle) : G.valid(n) ? n : fresh(aspect); back = []; fitView(); save(true);
    }

    /* ---------- Cửa sổ lớn và panel dùng chung một lưới ---------- */
    function tellOther(o) {
        if (!cs || typeof window.CSEvent !== 'function' || typeof cs.dispatchEvent !== 'function' || isUxp) return;
        try { var e = new window.CSEvent(EVENT, 'APPLICATION'); o.from = me; e.data = JSON.stringify(o); cs.dispatchEvent(e); } catch (x) { /* chỉ mất đồng bộ */ }
    }
    if (cs && typeof cs.addEventListener === 'function' && !isUxp) cs.addEventListener(EVENT, function (e) {
        var o = e && e.data; try { if (typeof o === 'string') o = JSON.parse(o); } catch (x) { return; }
        if (!o || o.from === me) return;
        if (o.t === 'hello') { if (!BIG) save(); return; }
        if (o.t === 'drawn') { sync(); return; }
        if (o.t === 'art') { if (/^data:image\/png;/.test(o.data)) usePic(o.data, true, String(o.path || ''), String(o.name || '')); return; }
        var n = o.t === 'state' && !drag ? parseState(typeof o.data === 'string' ? o.data : JSON.stringify(o.data)) : null; if (!n) return;
        remember(); use(n.s); op = n.op; save(true); paint();
    });
    function openBig() {
        var known = true, declared = false;
        try { var list = cs.getExtensions([WINDOW_ID]); if (Array.isArray(list)) known = list.some(function (x) { return x && x.id === WINDOW_ID; }); } catch (e) { /* cứ thử mở */ }
        if (!known) {
            try { declared = require('fs').readFileSync(require('path').join(window.scctlmFotoExtDir, 'CSXS', 'manifest.xml'), 'utf8').indexOf('"' + WINDOW_ID + '"') >= 0; } catch (e) { /* không đọc được */ }
            tell(declared ? 'Hãy khởi động lại Photoshop để dùng cửa sổ Lưới 3D.' : 'Bản cài thiếu cửa sổ Lưới 3D. Hãy cài lại bằng bộ cài mới của SCCTLM_Foto.', true); return;
        }
        save(); try { cs.requestOpenExtension(WINDOW_ID, ''); tell('Đã mở cửa sổ Lưới 3D. Chỉnh ở đâu thì chỗ kia cũng đổi theo.'); } catch (e) { tell('Không mở được cửa sổ Lưới 3D. Hãy khởi động lại Photoshop.', true); }
    }

    load(); paint();
    if (window.ResizeObserver) new ResizeObserver(function () { draw(); }).observe(stage);
    function visible() { return canvas.clientWidth > 0; }
    window.addEventListener('focus', function () { if (visible()) sync(); });
    if (BIG) window.scctlmFotoBoxGridStart = function () { sync(function () { if (host) readPhoto(true); }); tellOther({ t: 'hello' }); };
    else {
        document.addEventListener('card-shown', function (e) { if (e.detail.card === 'box-grid') { draw(); sync(); } });
        root.addEventListener('pointerenter', function () { if (!drag && Date.now() - asked > 2000) sync(); });
    }
}());
