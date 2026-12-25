// Engine của các card chép từ SCCTLM Vector (thư mục sv/), viết riêng cho Photoshop.
// Tên hàm và JSON vào ra giống engine của SV, nên bridge.js và các panel dùng chung. Không bao giờ hiện alert.
// Script dong-bo-ui/chep-sang-sf.js không đụng tới các file engine*.jsx.
#include "../font-lab/jsx/json2.jsx"
#include "align-math.jsx"
#include "superellipse-math.jsx"
#include "engine-core.jsx"
#include "engine-shape.jsx"
#include "engine-type.jsx"
#include "engine-bullet.jsx"
