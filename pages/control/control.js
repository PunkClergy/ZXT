const {
  u_scheduledCarApiList,
  u_scheduledAddUpdate,
  u_scheduledDel,
  u_carList
} = require('../../utils/request/data_info')
const {
  byGet,
  byPost
} = require('../../utils/request/http')
const API_SUCCESS_CODE = 1000;
Page({
  data: {
    agreementList: [],
    popupShow: false,
    isEdit: false,
    allowusePickerIndex: 0,
    weekList: ['周日', '周一', '周二', '周三', '周四', '周五', '周六'],
    weekMap: {
      0: true,
      1: true,
      2: true,
      3: true,
      4: true
    }, // 映射对象
    allowuseRange: ['禁止', '允许'],
    selectedWeekIndexList: [],
    formData: {},
    carPopupShow: false,
    currentRuleItem: null,
    carList: [],
    selectedCarIdList: [],
    viewCarPopupShow: false,
    viewCarArr: [],
    currentViewRule: null
  },
  onLoad() {
    wx.setNavigationBarTitle({
      title: '管控规则列表'
    });
  },
  onShow() {
    console.log(1221221212121)
    this.fetchAgreementData();
    this.fetchCarList();
  },
  formatWeekDay(str) {
    if (!str) return '-';
    const arr = str.split(',');
    const weekList = this.data.weekList;
    return arr.map(n => weekList[Number(n)] ?? '').filter(Boolean).join(' · ');
  },
  /**
   * 解析dayofweek字符串到选中数组
   */
  parseDayOfWeek(str) {
    if (!str) {
      this.setData({
        selectedWeekIndexList: [],
        weekMap: {}
      });
      return;
    }
    let list;
    // 判断是否包含逗号：逗号分隔 0,1,2 ；否则当成连续字符串 01234
    if (str.includes(',')) {
      list = str.split(',').map(item => Number(item)).filter(n => !isNaN(n));
    } else {
      list = str.split('').map(item => Number(item)).filter(n => !isNaN(n));
    }
    // 生成 weekMap
    const weekMap = {};
    list.forEach(n => weekMap[n] = true);
    this.setData({
      selectedWeekIndexList: list,
      weekMap
    });
  },

  buildDayOfWeek() {
    return this.data.selectedWeekIndexList.join(',');
  },
  // 切换星期
  toggleWeek(e) {
    const idx = e.currentTarget.dataset.idx;
    let list = [...this.data.selectedWeekIndexList];
    const i = list.indexOf(idx);
    if (i > -1) {
      list.splice(i, 1);
    } else {
      list.push(idx);
    }
    // 转为map
    const weekMap = {};
    list.forEach(num => weekMap[num] = true);
    this.setData({
      selectedWeekIndexList: list,
      weekMap
    })
  },
  getSubmitForm() {
    const form = this.data.formData;
    return {
      id: form?.id || '',
      title: (form?.title || '').trim(),
      starttime: form?.starttime || '',
      endtime: form?.endtime || '',
      dayofweek: this.buildDayOfWeek(),
      vehids: form?.vehids || '',
      allowuse: Number(form?.allowuse ?? 0),
      bak: (form?.bak || '').trim()
    };
  },
  validateForm() {
    const submit = this.getSubmitForm();
    if (!submit.title) {
      wx.showToast({
        title: '请输入规则标题',
        icon: 'none'
      });
      return false;
    }
    return true;
  },
  // GET - 获取管控规则列表
  async fetchAgreementData() {
    this.setData({
      agreementList: []
    });
    try {
      const url = `${getApp().data.k1swUrl}${u_scheduledCarApiList.URL}`
      console.log(url, '2344')
      const response = await byGet(url, {})
      if (response?.data?.code === API_SUCCESS_CODE && Array.isArray(response.data.content)) {
        this.setData({
          agreementList: response.data.content
        });
      }
    } catch (err) {
      console.error(`获取管控规则列表失败:`, err)
      wx.showToast({
        title: '获取规则列表失败',
        icon: 'none'
      });
    }
  },
  // GET - 车辆列表
  async fetchCarList() {
    console.log(11144444444444444411)
    try {
      const url = `${getApp().data.k1swUrl}${u_carList.URL}`
      console.log(url, '33333000')
      const response = await byGet(url, {})
      if (response?.data?.code === API_SUCCESS_CODE) {
        const list = Array.isArray(response.data.content) ? response.data.content : [];
        this.setData({
          carList: list
        });
      }
    } catch (err) {
      console.error(`获取车辆列表失败:`, err)
      wx.showToast({
        title: '获取车辆列表失败',
        icon: 'none'
      });
    }
  },
  openAddPopup() {
    this.setData({
      isEdit: false,
      popupShow: true
    });
    this.resetForm();
  },
  openEditPopup(e) {
    const item = e.currentTarget.dataset.item;
    this.setData({
      isEdit: true,
      formData: {
        ...item
      },
      allowusePickerIndex: Number(item.allowuse || 0),
      popupShow: true,
    });
    this.parseDayOfWeek(item.dayofweek);
  },
  closePopup() {
    this.setData({
      popupShow: false
    });
  },
  resetForm() {
    this.setData({
      formData: {},
      allowusePickerIndex: 0,
      selectedWeekIndexList: []
    });
  },
  onAllowuseChange(e) {
    const idx = Number(e.detail.value);
    const form = this.data.formData;
    form.allowuse = idx;
    this.setData({
      allowusePickerIndex: idx,
      formData: form
    });
  },
  onStartTimeChange(e) {
    const val = e.detail.value;
    const form = this.data.formData;
    form.starttime = val;
    this.setData({
      formData: form
    });
  },
  onEndTimeChange(e) {
    const val = e.detail.value;
    const form = this.data.formData;
    form.endtime = val;
    this.setData({
      formData: form
    });
  },
  onTitleInput(e) {
    const val = e.detail.value;
    const form = this.data.formData;
    form.title = val;
    this.setData({
      formData: form
    });
  },
  onBakInput(e) {
    const val = e.detail.value;
    const form = this.data.formData;
    form.bak = val;
    this.setData({
      formData: form
    });
  },
  // POST 新增/编辑规则
  handleSave() {
    if (!this.validateForm()) return;
    const temp = this.getSubmitForm();
    const url = `${getApp().data.k1swUrl}${u_scheduledAddUpdate.URL}`
    byPost(url, temp, (response) => {
      if (response.data.code == API_SUCCESS_CODE) {
        this.closePopup();
        this.fetchAgreementData();
        wx.showToast({
          title: response.data?.msg || '保存成功'
        })
      } else {
        wx.showToast({
          title: response.data?.msg || '保存失败'
        })
      }
    });
  },
  // POST 删除规则
  handleDelete(e) {
    const item = e.currentTarget.dataset.item;
    wx.showModal({
      title: '提示',
      content: '确认删除该管控规则？',
      success: (res) => {
        if (res.confirm) {
          const param = {
            scheduledId: item.id
          }
          const url = `${getApp().data.k1swUrl}${u_scheduledDel.URL}`
          byPost(url, param, (response) => {
            if (response.data.code == API_SUCCESS_CODE) {
              wx.showToast({
                title: response.data?.msg || '删除成功'
              })
              this.fetchAgreementData();
            } else {
              wx.showToast({
                title: response.data?.msg || '删除失败'
              })
            }
          });
        }
      }
    })
  },
  openCarPopup(e) {
    const item = e.currentTarget.dataset.item;
    let selectedCarIdList = [];
    if (item.vehids) {
      selectedCarIdList = item.vehids.split(',').map(s => Number(s)).filter(n => !isNaN(n));
    }
    // 遍历carList，匹配id，添加checked
    const newCarList = this.data.carList.map(car => {
      return {
        ...car,
        checked: selectedCarIdList.includes(car.id)
      }
    })
    this.setData({
      currentRuleItem: item,
      selectedCarIdList,
      carPopupShow: true,
      carList: newCarList
    });
  },
  closeCarPopup() {
    this.setData({
      carPopupShow: false,
      currentRuleItem: null,
      selectedCarIdList: []
    });
  },
  toggleCar(e) {
    console.log(e, '44343')
    const car = e.currentTarget.dataset.car;
    console.log(car, '000')
    let list = [...this.data.selectedCarIdList];
    const idx = list.indexOf(car.id);
    if (idx > -1) {
      list.splice(idx, 1);
    } else {
      list.push(car.id);
    }
    console.log(list)
    // 根据最新选中id列表，更新carList每一项的checked状态
    const newCarList = this.data.carList.map(item => ({
      ...item,
      checked: list.includes(item.id)
    }))
    this.setData({
      selectedCarIdList: list,
      carList: newCarList
    });
  },
  // POST 绑定车辆，复用u_scheduledAddUpdate
  confirmBindCar() {
    if (!this.data.currentRuleItem) return;
    const vehStr = this.data.selectedCarIdList.join(',');
    const formData = {
      ...this.data.currentRuleItem,
      vehids: vehStr
    };
    this.setData({
      formData
    });
    const submitParam = this.getSubmitForm();
    const url = `${getApp().data.k1swUrl}${u_scheduledAddUpdate.URL}`
    byPost(url, submitParam, (response) => {
      if (response.data.code == API_SUCCESS_CODE) {
        wx.showToast({
          title: response.data?.msg || '车辆绑定成功'
        })
        this.fetchAgreementData();
      } else {
        wx.showToast({
          title: response.data?.msg || '车辆绑定失败'
        })
      }
      this.closeCarPopup();
    });
  },
  openViewCarPopup(e) {
    const item = e.currentTarget.dataset.item;
    let viewCarArr = [];
    if (item.vehids) {
      const idArr = item.vehids.split(',').map(s => Number(s)).filter(n => !isNaN(n));
      viewCarArr = this.data.carList.filter(c => idArr.includes(c.id));
    }
    this.setData({
      currentViewRule: item,
      viewCarArr,
      viewCarPopupShow: true
    });
  },
  closeViewCarPopup() {
    this.setData({
      viewCarPopupShow: false,
      viewCarArr: [],
      currentViewRule: null
    });
  },
  // POST 解绑单车
  handleUnbindSingleCar(e) {
    const car = e.currentTarget.dataset.car;
    if (!this.data.currentViewRule) return;
    wx.showModal({
      title: '解除绑定',
      content: `确定解除车辆【${car.platenumber}】的绑定？`,
      success: (modalRes) => {
        if (!modalRes.confirm) return;
        const rule = this.data.currentViewRule;
        const oldIdArr = rule.vehids.split(',').map(s => Number(s)).filter(n => !isNaN(n));
        const newIdArr = oldIdArr.filter(id => id !== car.id);
        const newVehids = newIdArr.join(',');
        const formData = {
          ...rule,
          vehids: newVehids
        };
        this.setData({
          formData
        });
        const submitParam = this.getSubmitForm();
        const url = `${getApp().data.k1swUrl}${u_scheduledAddUpdate.URL}`
        byPost(url, submitParam, (response) => {
          if (response.data.code == API_SUCCESS_CODE) {
            wx.showToast({
              title: '解绑成功'
            })
            this.setData({
              viewCarPopupShow: false
            })
            this.fetchAgreementData();
            return
          
            const freshRule = this.data.agreementList.find(r => r.id === rule.id);
            if (freshRule) {
              this.openViewCarPopup({
                currentTarget: {
                  dataset: {
                    item: freshRule
                  }
                }
              });
            }
          } else {
            wx.showToast({
              title: response.data?.msg || '解绑失败'
            })
          }
        });
      }
    })
  },
  // 阻止冒泡空函数
  noop() {},
  // POST 全部解绑
  handleUnbindAllCar() {
    if (!this.data.currentViewRule) return;
    wx.showModal({
      title: '全部解绑',
      content: '确认解除该规则下所有绑定车辆？',
      success: (modalRes) => {
        if (!modalRes.confirm) return;
        const rule = this.data.currentViewRule;
        const formData = {
          ...rule,
          vehids: ''
        };
        this.setData({
          formData
        });
        const submitParam = this.getSubmitForm();
        const url = `${getApp().data.k1swUrl}${u_scheduledAddUpdate.URL}`
        byPost(url, submitParam, (response) => {
          if (response.data.code == API_SUCCESS_CODE) {
            wx.showToast({
              title: '全部解绑成功'
            })
            this.fetchAgreementData();
            this.closeViewCarPopup();
          } else {
            wx.showToast({
              title: response.data?.msg || '全部解绑失败'
            })
          }
        });
      }
    })
  }
})