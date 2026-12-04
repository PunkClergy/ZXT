const appUtil = require('../../../utils/app-util.js');
const urlUtil = require('../../../utils/url-util.js');

const DEFAULT_OIL = ['92#', '95#', '98#'];
const DEFAULT_FW = ['加油服务费'];

// 油量 / 油价相关接口统一走 k1sw 域名
const OIL_BASE = 'https://k1sw.wiselink.net.cn/';

Page({
  data: {
    loading: true,
    saving: false,
    oilItems: [],
    fwItems: []
  },

  onLoad() {
    this.getOilSet();
  },

  /* ---------------- 读取设置 ---------------- */

  getOilSet() {
    const param = {};
    param[urlUtil.getOilSet.companyId] = (getApp().data.userInfo || {}).fin3CompanyId;

    appUtil.showLoading('加载中...');
    appUtil.byPost(OIL_BASE + urlUtil.getOilSet.URL, param, (res) => {
      appUtil.hideLoading();

      if (!res) {
        this.setData({ loading: false, oilItems: this.buildDefaultOil(), fwItems: this.buildDefaultFw() });
        appUtil.showModal('请求发生错误，请检查网络！', false, function () {});
        return;
      }

      const data = res.data || {};
      if (data.code != 1000) {
        this.setData({ loading: false, oilItems: this.buildDefaultOil(), fwItems: this.buildDefaultFw() });
        // 未配置过（或接口报错）时给一份空白默认项，方便直接填
        return;
      }

      const content = data.content || {};
      const oilItems = this.mapToItems(content.oilSet);
      const fwItems = this.mapToItems(content.fwSet);

      this.setData({
        loading: false,
        oilItems: oilItems.length ? oilItems : this.buildDefaultOil(),
        fwItems: fwItems.length ? fwItems : this.buildDefaultFw()
      });
    });
  },

  // { '92#': 7.8 } -> [{ name: '92#', value: '7.8' }]
  mapToItems(obj) {
    if (!obj || typeof obj !== 'object') return [];
    const list = [];
    Object.keys(obj).forEach((key) => {
      const value = obj[key];
      list.push({
        name: key,
        value: (value === null || value === undefined) ? '' : String(value)
      });
    });
    return list;
  },

  buildDefaultOil() {
    return DEFAULT_OIL.map((name) => ({ name, value: '' }));
  },

  buildDefaultFw() {
    return DEFAULT_FW.map((name) => ({ name, value: '' }));
  },

  /* ---------------- 油价输入 ---------------- */

  onOilNameInput(e) {
    const index = Number(e.currentTarget.dataset.index);
    this.setData({
      ['oilItems[' + index + '].name']: e.detail.value
    });
  },

  onOilValueInput(e) {
    const index = Number(e.currentTarget.dataset.index);
    this.setData({
      ['oilItems[' + index + '].value']: e.detail.value
    });
  },

  addOilRow() {
    const oilItems = this.data.oilItems.concat([{ name: '', value: '' }]);
    this.setData({ oilItems });
  },

  delOilRow(e) {
    const index = Number(e.currentTarget.dataset.index);
    const oilItems = this.data.oilItems.slice();
    oilItems.splice(index, 1);
    this.setData({ oilItems });
  },

  /* ---------------- 服务费输入 ---------------- */

  onFwNameInput(e) {
    const index = Number(e.currentTarget.dataset.index);
    this.setData({
      ['fwItems[' + index + '].name']: e.detail.value
    });
  },

  onFwValueInput(e) {
    const index = Number(e.currentTarget.dataset.index);
    this.setData({
      ['fwItems[' + index + '].value']: e.detail.value
    });
  },

  addFwRow() {
    const fwItems = this.data.fwItems.concat([{ name: '', value: '' }]);
    this.setData({ fwItems });
  },

  delFwRow(e) {
    const index = Number(e.currentTarget.dataset.index);
    const fwItems = this.data.fwItems.slice();
    fwItems.splice(index, 1);
    this.setData({ fwItems });
  },

  /* ---------------- 校验与保存 ---------------- */

  // 过滤空行、校验必填与数值
  normalize(list, label) {
    const result = [];
    for (let i = 0; i < list.length; i++) {
      const name = String(list[i].name == null ? '' : list[i].name).trim();
      const raw = String(list[i].value == null ? '' : list[i].value).trim();

      if (!name && !raw) continue; // 整行空着，忽略

      if (!name) {
        return { error: '第 ' + (i + 1) + ' 行' + label + '名称未填写' };
      }
      if (raw === '') {
        return { error: name + ' 未填写金额' };
      }

      const num = Number(raw);
      if (isNaN(num) || num < 0) {
        return { error: name + ' 的金额请填写数字' };
      }

      // 后端要求 value 为字符串，这里原样保留用户输入的文本
      result.push({ name, value: raw });
    }
    return { list: result };
  },

  handleSave() {
    if (this.data.saving) return;

    const oil = this.normalize(this.data.oilItems, '油号');
    if (oil.error) {
      appUtil.showToast(oil.error);
      return;
    }
    if (!oil.list.length) {
      appUtil.showToast('请至少填写一个油号价格');
      return;
    }

    const fw = this.normalize(this.data.fwItems, '服务费');
    if (fw.error) {
      appUtil.showToast(fw.error);
      return;
    }

    this.doSave(oil.list, fw.list, 'array');
  },

  // listType: 'array' 传 [{name,value}]，'map' 传 { name: value }
  // 接口走 JSON body（application/json）
  doSave(oilList, fwList, listType) {
    const app = getApp();

    const oilPayload = listType === 'map' ? this.toMap(oilList) : oilList;
    const fwPayload = listType === 'map' ? this.toMap(fwList) : fwList;

    // 该接口不需要 companyId，公司身份由 token / session 决定
    const param = {};
    param[urlUtil.saveOilSet.oilSet] = oilPayload;
    param[urlUtil.saveOilSet.fwSet] = fwPayload;

    this.setData({ saving: true });
    appUtil.showLoading('保存中...');

    appUtil.byPostJson(OIL_BASE + urlUtil.saveOilSet.URL, JSON.stringify(param), (res) => {
      appUtil.hideLoading();
      this.setData({ saving: false });

      if (!res) {
        appUtil.showModal('请求发生错误，请检查网络！', false, function () {});
        return;
      }

      // 未登录时后端会 302 到 /login，此时 data 不是业务 JSON
      if (res.statusCode === 302 || res.statusCode === 401) {
        appUtil.showModal('登录状态已失效，请重新登录后再试', false, function () {});
        return;
      }

      let data = res.data || {};
      if (typeof data === 'string') {
        try {
          data = JSON.parse(data);
        } catch (e) {
          appUtil.showModal('返回数据解析失败，请重试', false, function () {});
          return;
        }
      }

      if (data.code == 1000) {
        app.data.oilSetChanged = Date.now();
        // 保存成功后停留在当前页，不自动返回
        appUtil.showToast(data.msg || '保存成功');
        return;
      }

      // 少见情况：后端要求 map 结构，自动换一种结构再试一次
      if (listType === 'array') {
        this.doSave(oilList, fwList, 'map');
        return;
      }

      appUtil.showModal(data.msg || '保存失败', false, function () {});
    });
  },

  toMap(list) {
    const map = {};
    list.forEach((item) => {
      map[item.name] = item.value;
    });
    return map;
  }
});
