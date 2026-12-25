// Phần riêng của SCCTLM Foto cho ui-theme.js và app-settings.js.
(function (w) {
    'use strict';
    var host = null;
    function cs() {
        if (!host) host = new w.CSInterface();
        return host;
    }

    w.AppSettingsConfig = {
        id: 'sf', short: 'Foto', host: 'Photoshop', themeShort: 'Theo Ps', minWidth: 260, apps: 'img/apps/',
        version: '.panel-version', update: '.update-button', reload: '.reload-panel', heart: '.donate-button',
        logo: 'img/logo.svg', preview: [['Độ sáng', 40], ['Làm mịn', 25]], go: 'Làm da tự động',
        news: 'https://github.com/SCCTLM-Labs/SCCTLM_Foto/releases/latest', issues: 'https://github.com/SCCTLM-Labs/SCCTLM_Foto/issues',
        license: 'SCCTLM Foto: bản quyền theo LICENSE và NOTICE của dự án.',
        // Người nhận ủng hộ: tên hiện trên thẻ, rồi tới chủ tài khoản đúng như ngân hàng ghi.
        give: [
            { n: 'Mạc Họa Kỳ', r: 'Ý tưởng, thiết kế UI/UX', a: 'team-mhk.jpg', qr: 'img/support-qr.png', own: 'TRAN THI THUONG', bank: 'TPBank', no: '9897.6386.789' },
            { n: 'Hồng Đức Dev', r: 'Lập trình, phát hành', a: 'team-duc.jpg', qr: 'img/support-qr-techcombank.png', own: 'NGUYEN HONG DUC', bank: 'Techcombank', no: '3886.0510.2002' }
        ],
        cs: cs,
        prefsFile: function () { return require('path').join(w.scctlmFotoUpdater.dataDir(), 'ui.json'); },
        openUrl: function (url) {
            if (!w.__adobe_cep__ && !w.scctlmFotoHost) return false;
            cs().openURLInDefaultBrowser(url);
        },
        hostVersion: function () {
            try {
                var env = cs().getHostEnvironment();
                if (typeof env === 'string') env = JSON.parse(env);
                return env.appVersion + ' · ' + cs().getOSInformation();
            } catch (e) { return 'không rõ'; }
        },
        diag: function () { w.scctlmFotoOpenDiagnostics(); },
        loadVideos: function (done) {
            var feed = w.scctlmFotoExploreFeed;
            function show(data) {
                done(data.videos.map(function (v) { return { id: v.id, title: feed.shortTitle(v.title), tags: v.title }; }));
            }
            var cached = feed.readCache();
            if (cached) show(cached);
            feed.load().then(function (data) { feed.writeCache(data); show(data); }).catch(function (error) {
                w.console.warn('SCCTLM_Foto explore:', error);
            });
        }
    };
}(window));
