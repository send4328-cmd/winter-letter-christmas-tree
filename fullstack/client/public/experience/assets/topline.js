// 右上角控制栏收起 / 展开。状态只留在本次会话的 DOM 里，不写 localStorage，刷新即恢复展开。
(function initTopline() {
  'use strict';
  const bar = document.querySelector('#topline');
  const collapse = document.querySelector('#topline-collapse');
  const expand = document.querySelector('#topline-expand');
  if (!bar || !collapse || !expand) return;

  function setCollapsed(collapsed) {
    bar.hidden = collapsed;
    expand.hidden = !collapsed;
    collapse.setAttribute('aria-expanded', String(!collapsed));
    expand.setAttribute('aria-expanded', String(!collapsed));
  }

  collapse.addEventListener('click', () => {
    if (!bar.hidden) setCollapsed(true);
  });
  expand.addEventListener('click', () => {
    if (bar.hidden) setCollapsed(false);
  });
})();
