const appUtil = require('../../utils/app-util.js');
const urlUtil = require('../../utils/url-util.js');
import {
  byGet,
  byPost
} from '../../utils/request/http';
import u_url from '../../utils/request/oil';
const {
  u_getCarStatus,
} = require('../../utils/request/map')
const {
  showLoading,
  hideLoading,
  showToast
} = require('../../utils/Inspect/tips')

// 油量 / 油尺相关接口统一走 k1sw 域名
const OIL_BASE = 'https://k1sw.wiselink.net.cn/';

// 收费状态取值：-1 未收费 / 0 不收费 / 1 已收费（见 utils/request/oil.js）
const CHARGE_STATUS = {
  PAID: 1,
  UNPAID: -1
}

/**
 * 油量换算（纯函数）
 * 设备有两种回传口径：
 *   1) typeOfReMailOil === 1：confirmOilRemainA 是百分比，剩余油量 = 油箱容积 * 百分比
 *   2) 其他：confirmOilRemainA 是升数，进度 = 升数 / 油箱容积
 * 统一做判空、除零保护与四舍五入（保留 1 位小数），remaining / progress 均返回 number
 */
function calcOil(confirmOilRemainA, typeOfReMailOil, xsgw) {
  const raw = Number(confirmOilRemainA)
  const tank = Number(xsgw)
  if (!Number.isFinite(raw) || raw < 0) {
    return {
      remaining: 0,
      progress: 0,
      valid: false
    }
  }

  const isPercent = Number(typeOfReMailOil) === 1
  let remaining = 0
  let progress = 0

  if (isPercent) {
    remaining = Number.isFinite(tank) && tank > 0 ? tank * raw / 100 : 0
    progress = raw
  } else {
    remaining = raw
    progress = Number.isFinite(tank) && tank > 0 ? raw / tank * 100 : 0
  }

  return {
    remaining: Math.round(remaining * 10) / 10,
    progress: Math.min(100, Math.max(0, Math.round(progress * 10) / 10)),
    valid: true
  }
}

Page({
  data: {
    s_background_picture_of_the_front_page: '',

    carItem: '', // 当前车辆
    items: [], // 检测记录列表
    page: 1,
    g_total: 0, // 服务端返回的总条数
    loading: false, // 列表请求中
    hasMore: true, // 是否还有下一页

    detecting: false, // 检测油量请求中，防重复点击
    oilShowModal: false, // 油量检测弹窗
    remaining_oil_quantity: 0, // 本次检测油量（L）
    total_oil_quantity: 0, // 油箱容积（L）
    progress: 0, // 油量百分比

    markStatusMod: false, // 标记收费状态弹窗
    charging: CHARGE_STATUS.PAID,
    charging_value: '',
    markildId: '',

    oidStatusMod: false, // 预估服务费计算方式说明弹窗

    qzOrderitems: [], // 在租订单
    selectedQzOrder: '',
    orderShowModal: false,

    oilSheetShow: false, // 油价档位选择弹层
    oilItems: []
  },

  // 全屏背景图
  initialiImageBaseConversion() {
    const imageMap = [{
      path: '/assets/images/home/car-bg.png',
      key: 's_background_picture_of_the_front_page'
    }];

    Promise.all(imageMap.map(item => new Promise(resolve => {
      wx.getFileSystemManager().readFile({
        filePath: item.path,
        encoding: 'base64',
        success: (res) => resolve({
          [item.key]: `data:image/png;base64,${res.data}`
        }),
        fail: () => resolve({})
      });
    }))).then(results => {
      const dataToUpdate = results.reduce((acc, curr) => ({
        ...acc,
        ...curr
      }), {});
      this.setData(dataToUpdate);
    });
  },

  /* ---------------- 列表与分页 ---------------- */

  // 拉取检测记录
  getOilList() {
    const {
      carItem,
      loading,
      hasMore,
      page
    } = this.data

    if (!carItem || !carItem.id) return Promise.resolve()
    if (loading || !hasMore) return Promise.resolve()

    const url = OIL_BASE + u_url.u_dipsticHistory.URL;
    const param = {
      [u_url.u_dipsticHistory.page]: page,
      [u_url.u_dipsticHistory.vehId]: carItem.id
    };

    this.setData({
      loading: true
    })
    appUtil.showLoading("加载中...")

    return byGet(url, param).then(response => {
      appUtil.hideLoading();
      const {
        code,
        count,
        content
      } = response.data || {};

      if (code !== 1000) {
        this.setData({
          loading: false
        })
        appUtil.showModal(response.data.msg || "请求失败", false, () => {});
        return;
      }

      const list = content || []
      const items = page === 1 ? list : this.data.items.concat(list)
      const total = Number(count) || items.length

      this.setData({
        g_total: total,
        items: items,
        loading: false,
        hasMore: list.length > 0 && items.length < total
      })

      if (!list.length && page > 1) {
        appUtil.showToast(`已加载全部数据：共${items.length}条`);
      }
    }).catch(error => {
      console.error("Error fetching oil list:", error);
      this.setData({
        loading: false
      })
      appUtil.showModal("网络错误，请稍后再试", false, () => {});
    });
  },

  // 触底加载下一页
  handleLower() {
    if (this.data.loading || !this.data.hasMore) return
    this.setData({
      page: this.data.page + 1
    })
    this.getOilList()
  },

  // 起租 / 还租 / 标记状态后统一刷新：清空列表、重置分页与油量
  refreshList() {
    this.setData({
      items: [],
      page: 1,
      g_total: 0,
      hasMore: true,
      remaining_oil_quantity: 0,
      total_oil_quantity: 0,
      progress: 0
    }, () => {
      this.getOilList()
    })
  },

  // 车辆列表页回传选中车辆（配合 navigateBack）
  updateCarItem(item) {
    if (!item) return
    this.setData({
      carItem: item,
      total_oil_quantity: Number(item.xsgw) || 0
    }, () => {
      this.refreshList()
    })
  },

  // 跳转车辆列表
  handleJumpCarList() {
    wx.navigateTo({
      url: '/pages/carManager/carList/carList?source=' + '/pages/carService/carService',
    })
  },

  /* ---------------- 油量检测 ---------------- */

  // 圆形图绘制
  drawProgressCircle(progress) {
    const percent = Math.min(100, Math.max(0, Number(progress) || 0))
    const query = wx.createSelectorQuery();
    query.select('#progressCanvas')
      .fields({
        node: true,
        size: true
      })
      .exec((res) => {
        const canvasInfo = res && res[0]
        // 弹窗未渲染时节点不存在，直接跳过，避免稳定复现的 TypeError
        if (!canvasInfo || !canvasInfo.node) return

        const canvas = canvasInfo.node;
        const ctx = canvas.getContext('2d');
        if (!ctx) return

        const dpr = wx.getSystemInfoSync().pixelRatio;
        canvas.width = canvasInfo.width * dpr;
        canvas.height = canvasInfo.height * dpr;
        ctx.scale(dpr, dpr);

        const centerX = canvasInfo.width / 2;
        const centerY = canvasInfo.height / 2;
        const radius = Math.min(centerX, centerY) - 10; // 圆环的半径
        const lineWidth = 10; // 圆环的宽度

        // 绘制背景圆环
        ctx.beginPath();
        ctx.arc(centerX, centerY, radius, 0, 2 * Math.PI);
        ctx.lineWidth = lineWidth;
        ctx.strokeStyle = '#eaeaea';
        ctx.stroke();

        // 创建渐变色
        const gradient = ctx.createLinearGradient(
          centerX - radius, centerY,
          centerX + radius, centerY
        );
        gradient.addColorStop(0, '#feb47b');
        gradient.addColorStop(1, '#ff7e5f');

        // 绘制渐变色进度圆环
        const endAngle = (percent / 100) * 2 * Math.PI - Math.PI / 2;
        ctx.beginPath();
        ctx.arc(centerX, centerY, radius, -Math.PI / 2, endAngle);
        ctx.lineWidth = lineWidth;
        ctx.strokeStyle = gradient;
        ctx.lineCap = 'round';
        ctx.stroke();
      });
  },

  // 检测油量
  getOilButtonTap() {
    const {
      carItem,
      detecting
    } = this.data

    if (detecting) return
    if (!carItem || !carItem.id) {
      appUtil.showToast('请先选择车辆')
      return
    }
    // 非自助取还车辆没有设备号，无法做油量检测
    if (!carItem.sn) {
      appUtil.showToast('该车不支持自助检测')
      return
    }

    this.setData({
      detecting: true
    })
    showLoading('检测中...');

    const url = OIL_BASE + u_getCarStatus.URL;
    // 注意：http.byPost 只有 (url, param, resultCallback, customHeaders) 四个参数，
    // 没有独立的 fail / complete 回调，detecting 必须在唯一的回调里复位，否则按钮会永久失效
    byPost(url, {
      [u_getCarStatus.sn]: carItem.sn
    }, (response) => {
      hideLoading()
      this.setData({
        detecting: false
      })

      if (!response || response.success === false) {
        showToast('获取信息失败，请重试');
        return
      }

      const res = response.data
      if (!res || res.code !== 1000) {
        appUtil.showToast((res && res.msg) || '检测失败，请重试');
        return
      }

      const info = res.content || {}
      const result = calcOil(info.confirmOilRemainA, info.typeOfReMailOil, carItem.xsgw)
      if (!result.valid) {
        appUtil.showModal('未读取到有效油量，请重试', false, () => {});
        return
      }

      this.setData({
        remaining_oil_quantity: result.remaining,
        total_oil_quantity: Number(carItem.xsgw) || 0,
        progress: result.progress,
        oilShowModal: true
      }, () => {
        // 弹窗渲染完成后再绘制，避免取不到 canvas 节点
        this.drawProgressCircle(result.progress)
      });
    });
  },

  oilcancelButttonTap() {
    this.setData({
      oilShowModal: false
    })
  },

  /* ---------------- 起租 ---------------- */

  startRent: function () {
    const cellData = this.data.carItem;
    if (!cellData || !cellData.id) return

    // 直接用字面量，避免 urlUtil.rentStart 缺失时抛错
    const param = {};
    param['vehId'] = cellData.id;
    param['sn'] = cellData.sn;
    param['renterName'] = ''; //对话框内容
    param['checkerName'] = (getApp().data.userInfo || {}).realname
    param['oil'] = this.data.remaining_oil_quantity;

    const rentStartUrl = (urlUtil.rentStart && urlUtil.rentStart.URL) || 'oilDipstickapi/rentStart';
    const startImgKey = (urlUtil.rentStart && urlUtil.rentStart.panelStartImg) || 'panelStartImg';

    appUtil.showLoading("加载中...")
    appUtil.uploadFile2(OIL_BASE + rentStartUrl, startImgKey, cellData.startPhotoPath, param, (res) => {
      appUtil.hideLoading();
      if (!res) {
        appUtil.showModal("请求发生错误，请检查网络！", false, function () {});
        return
      }

      let data = res.data;
      if (!appUtil.isEmpty(cellData.startPhotoPath)) {
        try {
          data = JSON.parse(data)
        } catch (e) {
          appUtil.showModal("返回数据解析失败，请重试", false, function () {});
          return
        }
      }

      if (!data || data.code != 1000) {
        appUtil.showModal((data && data.msg) || "起租失败", false, function () {});
        return
      }

      this.setData({
        oilShowModal: false
      })
      appUtil.showModal(data.msg, false, function () {});
      this.refreshList()
    });
  },

  /* ---------------- 还租 ---------------- */

  rentEnd: function () {
    if (!this.data.carItem) return
    this.setData({
      oilShowModal: false,
      orderShowModal: true,
      selectedQzOrder: ''
    })
    this.getRentingOrder();
  },

  getRentingOrder: function () {
    const param = {};
    param[urlUtil.getRentingAndHistory.companyId] = (getApp().data.userInfo || {}).fin3CompanyId;
    param[urlUtil.getRentingAndHistory.vehId] = this.data.carItem.id;
    param[urlUtil.getRentingAndHistory.rentStatus] = 0; //在租

    appUtil.showLoading("加载中...")
    // 该接口走 GET，参数拼在 query 上
    appUtil.byGet(OIL_BASE + urlUtil.getRentingAndHistory.URL, param, (res) => {
      appUtil.hideLoading();
      if (!res || !res.data) {
        appUtil.showModal("请求发生错误，请检查网络！", false, function () {});
        return
      }

      const data = res.data;
      if (data.code == 1000) {
        this.setData({
          qzOrderitems: data.content || []
        })
      } else {
        appUtil.showModal(data.msg, false, function () {});
      }
    });
  },

  orderRadioChange(e) {
    // 兼容原生 radio-group（e.detail.value）与自绘选项（dataset.value）
    const value = e.detail && e.detail.value !== undefined ? e.detail.value : e.currentTarget.dataset.value
    this.setData({
      selectedQzOrder: value
    })
  },

  hideModal() {
    this.setData({
      orderShowModal: false
    })
  },

  rentEndCancel: function () {
    this.setData({
      orderShowModal: false
    })
  },

  zhijieRentEnd: function () {
    this.endRentSure(null, null);
  },

  qizhuRentEnd: function () {
    if (appUtil.isEmpty(this.data.selectedQzOrder)) {
      appUtil.showToast("请选择起租订单");
      return;
    }
    this.getOilPriceList();
  },

  getOilPriceList: function () {
    const param = {};
    param[urlUtil.getOilPriceList.companyId] = (getApp().data.userInfo || {}).fin3CompanyId;

    appUtil.showLoading("加载中...")
    appUtil.byPost(OIL_BASE + urlUtil.getOilPriceList.URL, param, (res) => {
      appUtil.hideLoading();
      if (!res) {
        appUtil.showModal("请求发生错误，请检查网络！", false, function () {});
        return
      }

      const data = res.data;
      if (data.code == 1000) {
        this.setData({
          oilItems: data.content || [],
          oilSheetShow: true
        })
      } else {
        appUtil.showModal(data.msg, false, function () {
          wx.navigateTo({
            url: '/pages/carService/oilPriceSet/oilPriceSet',
          })
        });
      }
    });
  },

  // 关闭油价档位弹层
  closeOilSheet() {
    this.setData({
      oilSheetShow: false
    })
  },

  sheetTap: function (e) {
    const oilPrice = e.currentTarget.id;
    this.setData({
      oilSheetShow: false
    })
    this.endRentSure(this.data.selectedQzOrder, oilPrice)
  },

  // 兼容旧绑定
  actionSheetChange() {
    this.closeOilSheet()
  },

  endRentSure: function (oilId, oilprice) {
    const {
      carItem,
      remaining_oil_quantity
    } = this.data
    if (!carItem || !carItem.id) return

    const param = {};
    if (!appUtil.isEmpty(oilId)) {
      param['id'] = oilId;
      param['oilPrice'] = oilprice;
    }
    param['sn'] = carItem.sn;
    param['checkerName'] = (getApp().data.userInfo || {}).realname
    param['oil'] = remaining_oil_quantity;
    param['vehId'] = carItem.id;

    const rentEndUrl = (urlUtil.rentEnd && urlUtil.rentEnd.URL) || 'oilDipstickapi/rentEnd';
    const endImgKey = (urlUtil.rentEnd && urlUtil.rentEnd.panelEndImg) || 'panelEndImg';

    appUtil.showLoading("加载中...")
    // 该接口走 form-data（multipart 上传）
    appUtil.uploadFile2(OIL_BASE + rentEndUrl, endImgKey, null, param, (res) => {
      appUtil.hideLoading();
      if (!res) {
        appUtil.showModal("请求发生错误，请检查网络！", false, function () {});
        return
      }

      const data = res.data;
      if (res.statusCode != 200) {
        appUtil.showModal("请求发生错误", false, function () {});
        return
      }
      if (typeof data === 'string') {
        try {
          this.parseRentEndResult(JSON.parse(data))
        } catch (e) {
          appUtil.showModal("返回数据解析失败，请重试", false, function () {});
        }
        return
      }
      this.parseRentEndResult(data)
    });
  },

  parseRentEndResult(data) {
    appUtil.showModal((data && data.msg) || "还租失败", false, function () {});
    if (!data || data.code != 1000) return

    this.setData({
      orderShowModal: false,
      oilSheetShow: false,
      qzOrderitems: [],
      selectedQzOrder: ''
    })
    this.refreshList()
  },

  /* ---------------- 标记收费状态 ---------------- */

  handleMarkStatus(evt) {
    const item = evt.currentTarget.dataset.item || {}
    this.setData({
      markStatusMod: true,
      markildId: item.id,
      charging: CHARGE_STATUS.PAID,
      charging_value: item.realcost ? String(item.realcost) : ''
    })
  },

  handleRadioChange(e) {
    // 兼容原生 radio-group（e.detail.value）与自绘选项（dataset.value）
    const value = e.detail && e.detail.value !== undefined ? e.detail.value : e.currentTarget.dataset.value
    this.setData({
      charging: value
    })
  },

  handleBindinput(e) {
    this.setData({
      charging_value: e.detail.value
    })
  },

  handleMarkCance() {
    this.setData({
      markStatusMod: false
    })
  },

  handleMarkSubmit() {
    const {
      charging,
      charging_value,
      markildId
    } = this.data

    if (!markildId) return
    if (charging == CHARGE_STATUS.PAID && appUtil.isEmpty(charging_value)) {
      appUtil.showToast('请输入实收金额')
      return
    }

    const param = {
      [u_url.u_setChargeStatus.oilRecordId]: markildId,
      [u_url.u_setChargeStatus.chargeStatus]: charging == CHARGE_STATUS.PAID ? CHARGE_STATUS.PAID : CHARGE_STATUS.UNPAID,
      [u_url.u_setChargeStatus.realCost]: charging == CHARGE_STATUS.PAID ? Number(charging_value) : 0
    };

    appUtil.showLoading("提交中...")
    byGet(OIL_BASE + u_url.u_setChargeStatus.URL, param).then(response => {
      appUtil.hideLoading();
      const data = response.data || {};
      if (data.code !== 1000) {
        appUtil.showModal(data.msg || "提交失败", false, () => {});
        return
      }

      this.setData({
        markStatusMod: false,
        markildId: '',
        charging: CHARGE_STATUS.PAID,
        charging_value: ''
      })
      appUtil.showToast(data.msg || "收费状态已更新")
      this.refreshList()
    }).catch(error => {
      console.error("Error setting charge status:", error);
      appUtil.hideLoading();
      appUtil.showModal("网络错误，请稍后再试", false, () => {});
    });
  },

  handleOilStatus() {
    this.setData({
      oidStatusMod: true
    })
  },

  handleOidMarkSubmit() {
    this.setData({
      oidStatusMod: false
    })
  },

  /* ---------------- 生命周期 ---------------- */

  onLoad: function (options) {
    const datails = options && options.datails
    if (datails) {
      let carItem = ''
      try {
        carItem = JSON.parse(datails)
      } catch (e) {
        appUtil.showToast('车辆信息解析失败')
      }
      if (carItem) {
        this.setData({
          carItem: carItem,
          total_oil_quantity: Number(carItem.xsgw) || 0
        }, () => {
          this.refreshList()
        })
      }
    }
  },

  onShow() {
    this.initialiImageBaseConversion()
  }
})
