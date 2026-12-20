#pragma once

static const char kKtvRemoteHtml[] = R"KTVHTML(<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <title>洛雪音乐 · 扫码点歌台</title>
  <style>
    :root {
      --bg: #0f1020;
      --card: #1a1c33;
      --card-2: #242746;
      --text: #f3f4ff;
      --muted: #9aa0c3;
      --accent: #ff4f9a;
      --accent-2: #35d49a;
      --border: rgba(255, 255, 255, 0.08);
      --danger: #ff6b6b;
    }
    * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif;
      background: radial-gradient(circle at top, #1f1940 0%, var(--bg) 55%);
      color: var(--text);
      min-height: 100vh;
      padding-bottom: 28px;
    }
    .header {
      position: sticky;
      top: 0;
      z-index: 20;
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 12px 16px;
      background: rgba(15, 16, 32, 0.92);
      backdrop-filter: blur(10px);
      border-bottom: 1px solid var(--border);
    }
    .brand { font-size: 17px; font-weight: 700; letter-spacing: 0.3px; }
    .brand span { color: var(--accent); }
    .conn {
      font-size: 12px;
      color: var(--muted);
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: #666;
    }
    .dot.ok { background: var(--accent-2); box-shadow: 0 0 8px var(--accent-2); }
    .dot.err { background: var(--danger); }
    .wrap { max-width: 640px; margin: 0 auto; padding: 12px 14px; }
    .now-card {
      background: linear-gradient(135deg, #25204d 0%, #191c34 100%);
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 14px;
      margin-bottom: 12px;
      box-shadow: 0 10px 26px rgba(0, 0, 0, 0.3);
    }
    .now-label { font-size: 11px; color: var(--accent-2); margin-bottom: 4px; letter-spacing: 0.5px; }
    .now-title { font-size: 18px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .now-singer { font-size: 13px; color: var(--muted); margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .prog-row { display: flex; align-items: center; gap: 8px; margin-top: 10px; font-size: 11px; color: var(--muted); }
    .prog-bar { flex: 1; height: 4px; border-radius: 99px; background: rgba(255,255,255,0.12); overflow: hidden; }
    .prog-fill { height: 100%; width: 0%; background: linear-gradient(90deg, var(--accent), var(--accent-2)); transition: width 0.5s linear; }
    .ctrl-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 8px;
      margin-top: 12px;
    }
    .ctrl-grid-2 {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 8px;
      margin-top: 8px;
    }
    button {
      border: 1px solid var(--border);
      background: var(--card-2);
      color: var(--text);
      border-radius: 12px;
      padding: 10px 8px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
    }
    button:active { transform: scale(0.97); opacity: 0.88; }
    button:disabled { opacity: 0.5; cursor: not-allowed; }
    .btn-vocal.active {
      background: linear-gradient(135deg, #ff4f9a, #ff7b54);
      border-color: transparent;
      color: #fff;
      box-shadow: 0 4px 14px rgba(255, 79, 154, 0.35);
    }
    .btn-acc {
      background: rgba(53, 212, 154, 0.14);
      border-color: rgba(53, 212, 154, 0.4);
      color: #6df0be;
    }
    .tabs {
      display: flex;
      gap: 8px;
      margin-bottom: 12px;
    }
    .tab {
      flex: 1;
      text-align: center;
      padding: 10px;
      border-radius: 12px;
      background: var(--card);
      color: var(--muted);
      font-weight: 600;
      font-size: 14px;
      border: 1px solid var(--border);
    }
    .tab.active {
      background: linear-gradient(135deg, #343866, #272b52);
      color: #fff;
      border-color: rgba(255, 79, 154, 0.5);
    }
    .search-box {
      display: flex;
      gap: 8px;
      margin-bottom: 10px;
    }
    .search-box input {
      flex: 1;
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 12px;
      color: var(--text);
      padding: 11px 14px;
      font-size: 15px;
      outline: none;
    }
    .search-box input:focus { border-color: var(--accent); }
    .btn-search {
      padding: 0 18px;
      background: var(--accent);
      border-color: transparent;
      color: #fff;
      font-size: 14px;
    }
    .chips {
      display: flex;
      gap: 6px;
      overflow-x: auto;
      padding-bottom: 6px;
      margin-bottom: 8px;
    }
    .chip {
      flex: 0 0 auto;
      padding: 6px 12px;
      border-radius: 99px;
      font-size: 12px;
      background: var(--card);
      color: var(--muted);
      border: 1px solid var(--border);
    }
    .chip.active {
      background: rgba(255, 79, 154, 0.2);
      border-color: var(--accent);
      color: #fff;
    }
    .list { display: flex; flex-direction: column; gap: 8px; }
    .row {
      display: flex;
      align-items: center;
      gap: 10px;
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 10px 12px;
    }
    .row-main { flex: 1; min-width: 0; }
    .row-title { font-size: 14px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .row-sub { font-size: 12px; color: var(--muted); margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .tag {
      display: inline-block;
      font-size: 10px;
      padding: 1px 5px;
      border-radius: 4px;
      background: rgba(255,255,255,0.1);
      color: #cfd4ff;
      margin-right: 5px;
      text-transform: uppercase;
    }
    .row-actions { display: flex; gap: 6px; flex-shrink: 0; }
    .row-actions button { padding: 7px 10px; font-size: 12px; border-radius: 10px; }
    .btn-add { background: rgba(53, 212, 154, 0.16); border-color: rgba(53, 212, 154, 0.45); color: #74f3c2; }
    .btn-now { background: rgba(255, 79, 154, 0.2); border-color: rgba(255, 79, 154, 0.5); color: #ff9ec7; }
    .btn-del { background: rgba(255, 107, 107, 0.14); border-color: rgba(255, 107, 107, 0.4); color: #ff9b9b; }
    .empty { text-align: center; color: var(--muted); padding: 36px 12px; font-size: 14px; }
    .toast {
      position: fixed;
      left: 50%;
      bottom: 24px;
      transform: translateX(-50%);
      background: rgba(18, 20, 40, 0.96);
      border: 1px solid rgba(255, 255, 255, 0.18);
      color: #fff;
      padding: 9px 16px;
      border-radius: 99px;
      font-size: 13px;
      z-index: 99;
      opacity: 0;
      pointer-events: none;
      transition: opacity 0.2s;
      max-width: 90vw;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .toast.show { opacity: 1; }
  </style>
</head>
<body>
  <div class="header">
    <div class="brand">洛雪音乐 · <span>扫码点歌台</span></div>
    <div class="conn"><span id="connDot" class="dot"></span><span id="connText">连接中</span></div>
  </div>

  <div class="wrap">
    <div class="now-card">
      <div class="now-label">正在播放</div>
      <div id="nowTitle" class="now-title">暂无播放</div>
      <div id="nowSinger" class="now-singer">请在下方搜歌点歌</div>
      <div class="prog-row">
        <span id="timeNow">00:00</span>
        <div class="prog-bar"><div id="progFill" class="prog-fill"></div></div>
        <span id="timeMax">00:00</span>
      </div>
      <div class="ctrl-grid">
        <button id="btnToggle" type="button">⏯ 播放/暂停</button>
        <button id="btnNext" type="button">⏭ 切歌</button>
        <button id="btnReplay" type="button">🔁 重唱</button>
      </div>
      <div class="ctrl-grid-2">
        <button id="btnVocal" class="btn-vocal" type="button">🎤 原唱（点此伴唱）</button>
        <button id="btnAcc" class="btn-acc" type="button">🎵 搜官方伴奏</button>
      </div>
    </div>

    <div class="tabs">
      <div id="tabSearch" class="tab active">搜歌点歌</div>
      <div id="tabQueue" class="tab">已点歌单 (0)</div>
    </div>

    <div id="panelSearch">
      <div class="search-box">
        <input id="searchInput" type="search" placeholder="输入歌名 / 歌手 / 歌名 伴奏" autocomplete="off" />
        <button id="btnSearch" class="btn-search" type="button">搜索</button>
      </div>
      <div id="sourceChips" class="chips"></div>
      <div id="searchList" class="list">
        <div class="empty">输入想唱的歌曲名称开始点歌</div>
      </div>
    </div>

    <div id="panelQueue" style="display:none">
      <div id="queueList" class="list">
        <div class="empty">当前没有已点歌曲</div>
      </div>
    </div>
  </div>

  <div id="toast" class="toast"></div>

  <script>
    (function () {
      var SOURCES = [
        { id: 'all', name: '全部' },
        { id: 'kw', name: '酷我' },
        { id: 'wy', name: '网易' },
        { id: 'tx', name: 'QQ' },
        { id: 'kg', name: '酷狗' },
        { id: 'mg', name: '咪咕' }
      ];
      var SOURCE_LABELS = { kw: '酷我', wy: '网易', tx: 'QQ', kg: '酷狗', mg: '咪咕' };
      var activeSource = 'all';
      var activeTab = 'search';
      var vocalEnabled = false;
      var toastTimer = null;

      function $(id) { return document.getElementById(id); }

      function showToast(msg) {
        var el = $('toast');
        el.textContent = msg;
        el.className = 'toast show';
        if (toastTimer) clearTimeout(toastTimer);
        toastTimer = setTimeout(function () {
          el.className = 'toast';
        }, 2200);
      }

      function esc(str) {
        return String(str == null ? '' : str)
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;');
      }

      function apiFetch(path, method, body) {
        var opts = { method: method || 'GET', headers: {} };
        if (body !== undefined) {
          opts.headers['Content-Type'] = 'application/json';
          opts.body = JSON.stringify(body);
        }
        return fetch(path, opts).then(function (r) {
          return r.json().catch(function () { return { ok: false, error: 'Invalid JSON' }; });
        });
      }

      function renderChips() {
        var box = $('sourceChips');
        box.innerHTML = '';
        SOURCES.forEach(function (s) {
          var div = document.createElement('button');
          div.type = 'button';
          div.className = 'chip' + (activeSource === s.id ? ' active' : '');
          div.textContent = s.name;
          div.onclick = function () {
            activeSource = s.id;
            renderChips();
            if ($('searchInput').value.trim()) doSearch();
          };
          box.appendChild(div);
        });
      }

      function switchTab(tab) {
        activeTab = tab;
        $('tabSearch').className = 'tab' + (tab === 'search' ? ' active' : '');
        $('tabQueue').className = 'tab' + (tab === 'queue' ? ' active' : '');
        $('panelSearch').style.display = tab === 'search' ? 'block' : 'none';
        $('panelQueue').style.display = tab === 'queue' ? 'block' : 'none';
        if (tab === 'queue') refreshStatus();
      }

      function renderQueue(queue) {
        $('tabQueue').textContent = '已点歌单 (' + queue.length + ')';
        var box = $('queueList');
        if (!queue.length) {
          box.innerHTML = '<div class="empty">当前没有已点歌曲，去搜歌点歌吧</div>';
          return;
        }
        box.innerHTML = '';
        queue.forEach(function (item, idx) {
          var row = document.createElement('div');
          row.className = 'row';
          var tag = SOURCE_LABELS[item.source] || item.source || '';
          row.innerHTML =
            '<div class="row-main">' +
              '<div class="row-title">' + (idx + 1) + '. ' + esc(item.name) + '</div>' +
              '<div class="row-sub">' + (tag ? '<span class="tag">' + esc(tag) + '</span>' : '') + esc(item.singer) + '</div>' +
            '</div>' +
            '<div class="row-actions">' +
              (idx > 0 ? '<button type="button" class="btn-now">置顶</button>' : '') +
              '<button type="button" class="btn-del">移除</button>' +
            '</div>';
          var topBtn = row.querySelector('.btn-now');
          if (topBtn) {
            topBtn.onclick = function () {
              apiFetch('/api/queue/top', 'POST', { index: idx }).then(function (d) {
                showToast(d.ok ? '已置顶：' + item.name : (d.error || '操作失败'));
                refreshStatus();
              });
            };
          }
          row.querySelector('.btn-del').onclick = function () {
            apiFetch('/api/queue/remove', 'POST', { index: idx }).then(function (d) {
              showToast(d.ok ? '已移除：' + item.name : (d.error || '操作失败'));
              refreshStatus();
            });
          };
          box.appendChild(row);
        });
      }

      function refreshStatus() {
        apiFetch('/api/status', 'GET').then(function (d) {
          if (!d || !d.ok) throw new Error('bad status');
          $('connDot').className = 'dot ok';
          $('connText').textContent = '已连接';
          var cur = d.current;
          $('nowTitle').textContent = cur && cur.name ? cur.name : '暂无播放';
          $('nowSinger').textContent = cur && cur.singer ? cur.singer : (d.statusText || '请在下方搜歌点歌');
          $('timeNow').textContent = d.progress && d.progress.nowPlayTimeStr ? d.progress.nowPlayTimeStr : '00:00';
          $('timeMax').textContent = d.progress && d.progress.maxPlayTimeStr ? d.progress.maxPlayTimeStr : '00:00';
          var pct = d.progress && typeof d.progress.progress === 'number' ? Math.max(0, Math.min(100, d.progress.progress * 100)) : 0;
          $('progFill').style.width = pct.toFixed(1) + '%';
          $('btnToggle').textContent = d.isPlay ? '⏸ 暂停' : '▶ 播放';
          vocalEnabled = !!d.vocalRemoval;
          $('btnVocal').className = 'btn-vocal' + (vocalEnabled ? ' active' : '');
          $('btnVocal').textContent = vocalEnabled ? '🎤 伴唱中（消人声）' : '🎤 原唱（点此伴唱）';
          renderQueue(Array.isArray(d.queue) ? d.queue : []);
        }).catch(function () {
          $('connDot').className = 'dot err';
          $('connText').textContent = '断开连接';
        });
      }

      function doSearch() {
        var q = $('searchInput').value.trim();
        if (!q) {
          showToast('请输入歌名或歌手');
          return;
        }
        var box = $('searchList');
        box.innerHTML = '<div class="empty">搜索中...</div>';
        $('btnSearch').disabled = true;
        apiFetch('/api/search?q=' + encodeURIComponent(q) + '&source=' + encodeURIComponent(activeSource), 'GET')
          .then(function (d) {
            $('btnSearch').disabled = false;
            if (!d || !d.ok) {
              box.innerHTML = '<div class="empty">搜索失败：' + esc(d && d.error ? d.error : '请重试') + '</div>';
              return;
            }
            var list = Array.isArray(d.list) ? d.list : [];
            if (!list.length) {
              box.innerHTML = '<div class="empty">未找到相关歌曲，可换个平台或关键词试试</div>';
              return;
            }
            box.innerHTML = '';
            list.forEach(function (item) {
              var row = document.createElement('div');
              row.className = 'row';
              var tag = SOURCE_LABELS[item.source] || item.source || '';
              var extra = [item.singer, item.interval].filter(Boolean).join(' · ');
              row.innerHTML =
                '<div class="row-main">' +
                  '<div class="row-title">' + esc(item.name) + '</div>' +
                  '<div class="row-sub">' + (tag ? '<span class="tag">' + esc(tag) + '</span>' : '') + esc(extra) + '</div>' +
                '</div>' +
                '<div class="row-actions">' +
                  '<button type="button" class="btn-add">点歌</button>' +
                  '<button type="button" class="btn-now">插播</button>' +
                '</div>';
              row.querySelector('.btn-add').onclick = function () {
                apiFetch('/api/queue', 'POST', { id: item.id, isTop: false }).then(function (res) {
                  showToast(res.ok ? '已加入已点：' + item.name : (res.error || '点歌失败'));
                  refreshStatus();
                });
              };
              row.querySelector('.btn-now').onclick = function () {
                apiFetch('/api/play', 'POST', { id: item.id }).then(function (res) {
                  showToast(res.ok ? '正在插播：' + item.name : (res.error || '插播失败'));
                  refreshStatus();
                });
              };
              box.appendChild(row);
            });
          })
          .catch(function () {
            $('btnSearch').disabled = false;
            box.innerHTML = '<div class="empty">网络异常，请确认与主机在同一 Wi-Fi</div>';
          });
      }

      $('tabSearch').onclick = function () { switchTab('search'); };
      $('tabQueue').onclick = function () { switchTab('queue'); };
      $('btnSearch').onclick = doSearch;
      $('searchInput').addEventListener('keydown', function (e) {
        if (e.key === 'Enter') doSearch();
      });

      $('btnToggle').onclick = function () {
        apiFetch('/api/control', 'POST', { action: 'toggle' }).then(function (d) {
          showToast(d.ok ? '已切换播放状态' : (d.error || '操作失败'));
          setTimeout(refreshStatus, 200);
        });
      };
      $('btnNext').onclick = function () {
        apiFetch('/api/control', 'POST', { action: 'next' }).then(function (d) {
          showToast(d.ok ? '已切歌' : (d.error || '操作失败'));
          setTimeout(refreshStatus, 400);
        });
      };
      $('btnReplay').onclick = function () {
        apiFetch('/api/control', 'POST', { action: 'replay' }).then(function (d) {
          showToast(d.ok ? '已从头重唱' : (d.error || '操作失败'));
          setTimeout(refreshStatus, 200);
        });
      };
      $('btnVocal').onclick = function () {
        apiFetch('/api/vocal', 'POST', { enabled: !vocalEnabled }).then(function (d) {
          if (d.ok) {
            vocalEnabled = !!d.enabled;
            showToast(vocalEnabled ? '已开启实时伴唱（消人声）' : '已切回原唱');
            refreshStatus();
          } else {
            showToast(d.error || '切换失败');
          }
        });
      };
      $('btnAcc').onclick = function () {
        var btn = $('btnAcc');
        btn.disabled = true;
        btn.textContent = '🔍 搜索伴奏中...';
        apiFetch('/api/accompaniment', 'POST', {}).then(function (d) {
          btn.disabled = false;
          btn.textContent = '🎵 搜官方伴奏';
          if (d && d.ok) {
            showToast('已切换伴奏：' + (d.name || ''));
            refreshStatus();
          } else {
            showToast((d && d.error) || '未找到伴奏，可点“伴唱”消人声');
          }
        }).catch(function () {
          btn.disabled = false;
          btn.textContent = '🎵 搜官方伴奏';
          showToast('搜索伴奏失败');
        });
      };

      renderChips();
      refreshStatus();
      setInterval(refreshStatus, 2000);
    })();
  </script>
</body>
</html>
)KTVHTML";
