/*
 * Phối cảnh: lịch sử hoàn tác và bộ nhớ đường ràng buộc theo từng ảnh/layer (không DOM, không Photoshop).
 */
(function (root) {
    'use strict';

    var MAX_STEPS = 100;
    var MAX_RECORDS = 30;
    var MEMORY_ONLY = 'mem:'; // khoá không định danh được qua lần mở sau: chỉ giữ trong phiên cửa sổ

    function clone(value) { return JSON.parse(JSON.stringify(value)); }

    function createHistory(initial) {
        var steps = [JSON.stringify(initial)];
        var index = 0;
        return {
            // Trả về false khi không có gì thay đổi so với bước hiện tại.
            push: function (snapshot) {
                var text = JSON.stringify(snapshot);
                if (text === steps[index]) return false;
                steps = steps.slice(0, index + 1);
                steps.push(text);
                if (steps.length > MAX_STEPS) steps.shift();
                index = steps.length - 1;
                return true;
            },
            undo: function () { return index > 0 ? JSON.parse(steps[--index]) : null; },
            redo: function () { return index < steps.length - 1 ? JSON.parse(steps[++index]) : null; },
            canUndo: function () { return index > 0; },
            canRedo: function () { return index < steps.length - 1; }
        };
    }

    function createStore(storage, storageKey) {
        var records = {};
        try { records = JSON.parse(storage.getItem(storageKey)) || {}; } catch (e) { records = {}; }

        function save() {
            var keys = Object.keys(records).sort(function (a, b) { return (records[b].t || 0) - (records[a].t || 0); });
            keys.slice(MAX_RECORDS).forEach(function (k) { delete records[k]; });
            var persisted = {};
            Object.keys(records).forEach(function (k) {
                if (k.indexOf(MEMORY_ONLY) !== 0) persisted[k] = records[k];
            });
            try { storage.setItem(storageKey, JSON.stringify(persisted)); } catch (e) { /* bộ nhớ đầy hoặc bị chặn */ }
        }

        return {
            get: function (key) { return records[key] ? clone(records[key]) : null; },
            set: function (key, snapshot, applied) {
                if (!key) return;
                if (!snapshot.constraints.length) {
                    delete records[key];
                } else {
                    records[key] = clone(snapshot);
                    records[key].applied = !!applied;
                    records[key].t = Date.now();
                }
                save();
            }
        };
    }

    root.scctlmFotoPerspectiveHistory = { MEMORY_ONLY: MEMORY_ONLY, createHistory: createHistory, createStore: createStore };
}(window));
