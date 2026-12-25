// Dữ liệu dùng chung cho SCCTLM Vector và SCCTLM Foto (giữ hai bản giống nhau): danh sách Hệ sinh thái, nội dung Thông tin, video dự phòng khi mất mạng.
(function (w) {
  'use strict';
  var GROUP = 'https://www.facebook.com/groups/sangchoichutoilammau';
  w.AppSettingsData = {
    group: GROUP,
    youtube: 'https://www.youtube.com/@scctlm',
    playlists: 'https://www.youtube.com/@scctlm/playlists',
    // Theo danh sách của Mạc Họa Kỳ Studio (src/hesinhthai.js), thêm SCCTLM Font. Không có u = chưa có trang tải công khai.
    eco: [
      { id: 'mhk', n: 'Mạc Họa Kỳ Studio', t: 'Logo, chữ thành 3D và hiệu ứng', i: 'mhk.svg', by: 'Mạc Họa Kỳ', soon: 1 },
      { id: 'sv', n: 'SCCTLM Vector', t: 'Plugin Illustrator: lưới, artboard, xuất file', i: 'scctlm.svg', tag: 'Ai', by: 'SCCTLM', u: 'https://github.com/SCCTLM-Labs/SCCTLM_Vector/releases/latest' },
      { id: 'sf', n: 'SCCTLM Foto', t: 'Plugin Photoshop: hậu kỳ ảnh nhanh', i: 'scctlm.svg', tag: 'Ps', by: 'SCCTLM', u: 'https://github.com/SCCTLM-Labs/SCCTLM_Foto/releases/latest' },
      { id: 'font', n: 'SCCTLM Font', t: 'Plugin Illustrator: làm font tiếng Việt', i: 'scctlm-font.png', by: 'SCCTLM', u: 'https://github.com/SCCTLM-Labs/SCCTLM_Font/releases/latest' },
      { id: 'synk', n: 'S.ynk', t: 'Tháo ổ an toàn, theo dõi máy', i: 'synk.svg', by: 'Mạc Họa Kỳ', u: 'https://github.com/Hong-Duc-Dev-Labs/synk/releases/latest' },
      { id: 'magic', n: 'MagicDown', t: 'Tải file và video tốc độ cao', i: 'magic-down.png', by: 'Hồng Đức', u: 'https://github.com/Hong-Duc-Dev-Labs/magic-down/releases/latest' },
      { id: 'sonder', n: 'Sonder', t: 'Nghe nhạc lossless trên máy', i: 'sonder.png', by: 'Hồng Đức', u: 'https://github.com/Hong-Duc-Dev-Labs/sonder/releases/latest' }
    ],
    team: [
      { n: 'Mạc Họa Kỳ', r: 'Ý tưởng, thiết kế UI/UX, thử nghiệm', a: 'team-mhk.jpg', u: 'https://www.facebook.com/machoaky.design/', w: 'Facebook' },
      { n: 'Hồng Đức Dev', r: 'Lập trình, phát hành và bảo trì', a: 'team-duc.jpg', u: 'https://github.com/hongducdev', w: 'GitHub' }
    ],
    about: 'SCCTLM là viết tắt của Sáng chơi chữ, Tối làm màu: cộng đồng chia sẻ typography, Photoshop và Illustrator cho người Việt. Các công cụ ở đây làm ra từ chính việc thiết kế hằng ngày.',
    videos: [
      { id: 'kXFvjApaEes', title: '#30 Hiệu ứng chữ Phú Thọ', tags: 'Typography Photoshop Illustrator' },
      { id: 'KAMfVNKMzZE', title: '#29 Hiệu ứng chữ Vành Đai - god of war: laufey', tags: 'Typography Photoshop Illustrator' },
      { id: 'EVNVRwf4STk', title: '#28 Hiệu ứng chữ 85k Thành Viên', tags: 'Typography Photoshop Illustrator' },
      { id: '5XGwl2ekK6w', title: '#26 Logo Typography ZOMBIE V4 (Bloodring)', tags: 'Typography Photoshop Illustrator' },
      { id: 'J6iwutiI_rE', title: '#25 Typography Game Kiếm Hiệp', tags: 'Typography Photoshop Illustrator' },
      { id: '11Pcrt4Jx90', title: 'Cài SCCTLM_Foto trên Win & Mac', tags: 'Photoshop' },
      { id: 'dElqqocxv-4', title: 'Test nhanh plugin SCCTLM_Foto cho Photoshop', tags: 'Photoshop' }
    ]
  };
}(window));
