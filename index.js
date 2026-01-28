import React from 'react'
import reactCSS from 'reactcss'
import goLogin from '@/utils/goLogin'
import { wxSetCookie } from '@/utils/util'
import _ from 'lodash'
import xss from 'xss'
import { throttle, } from 'lodash'
import sendTrack from '@/utils/sendTrack'
import { getGeneralUrlParam, } from '@/utils/urlParams'
import bridgeUtils from '@/utils/bridgeUtils'
import getMockData from './configs/editorData'
import {
    checkHbyPermission,
    fetchActivityList,
    fetchHBYResult,
    fetchWinList,
    setHbyActivityReminder,
    hbyAuthConfirm,
} from './utils/fetchData'
import RedPacket from './components/redPacket/index.js'
import { Toast } from 'antd-mobile'
import Slider from "react-slick"
import moment from 'moment'
import styles from './index.styl'
import Popbox from '../.internal/Popbox/index'
import ActiveItemImage from './assets/active@3x.png'

// 预加载图片
const PreloadImg = [
    'https://img.ljcdn.com/growth-activity/1598009980051.png', //抢红包背景图
    'https://img.ljcdn.com/growth-activity/1598012725462.png', //准备
    'https://img.ljcdn.com/growth-activity/1598012765024.png', //GO
    'https://img.ljcdn.com/growth-activity/1598012802411.png', //3
    'https://img.ljcdn.com/growth-activity/1598012826243.png', //2
    'https://img.ljcdn.com/growth-activity/1598012850789.png', //1
    'https://img.ljcdn.com/growth-activity/1598076518341.png', //倒计时图片
    'https://img.ljcdn.com/growth-activity/1598075833493.png', //warmUpBanner主题文案
    'https://img.ljcdn.com/growth-activity/1598077351190.png', //进度条
    'https://img.ljcdn.com/growth-activity/1598084777540.png', //红包 open
    'https://img.ljcdn.com/growth-activity/1598084823987.png', //红包 close
]

const WARMUPIMGMAP = {
    5: 'https://img.ljcdn.com/growth-activity/1598012725462.png',//准备
    4: 'https://img.ljcdn.com/growth-activity/1598012802411.png',
    3: 'https://img.ljcdn.com/growth-activity/1598012826243.png',
    2: 'https://img.ljcdn.com/growth-activity/1598012850789.png',
    1: 'https://img.ljcdn.com/growth-activity/1598012765024.png',//GO
}
// 场次状态 0 已结束 1 进行中 2 即将开始
const POSITIONRUNNING = 1;
const POSITIONUPCOMING = 2;
const POSITIONFINISH = 0;
// 场次类型 1 固定 0 非固定
const POSITIONSETTIME = 1;
const POSITIONUNSETTIME = 0;
const AGENTID = xss(getGeneralUrlParam('agent_id')) || '';
export default class HongBaoYu extends React.Component {

    constructor(props) {
        super(props)
        this.state = {
            loading: true,
            carouselList: [],
            activityList: [],
            currentActivity: {},
            unSetTimeModal: false,//是否有非固定场次
            showComponent: false,
            redPacketShow: false,
            redPacketMaskShow: false,
            redPacketPageShow: false,
            warmUpShow: false,
            getRedPacketNum: 0,
            processBarWidth: 180,
            redPackets: [],//红包数组
            warmUpTipsImg: 'https://img.ljcdn.com/growth-activity/1598012725462.png',
            showRequestResult: false,
            resultData: {},//抽奖结果
        }
        this.templateId = '';
        this.cityId = '';
        this.activityId = '';
        this.warmUpTimer = null;//ready go
        this.warmUpCount = 5;
        this.redPacketTotal = 6;
        this.processTimer = null;//进度条
        this.animation = null;
        this.redPacketWidth = 101;//红包默认宽度
        this.winW = document.documentElement.clientWidth;
        this.winH = document.documentElement.clientHeight - 100;
        this.handleAuthConfirm = throttle(this.handleAuthConfirm, 500);
    }

    sendTrackWrapper = (id, event, zujian_name,) => {
        const { GlobalOasis = {}, templateId } = this.props;
        const { activityId, cityName, cityId, } = GlobalOasis;
        sendTrack({
            id: id,
            event: event,
            param: {
                activityid: activityId,
                city_name: cityName,
                city_code: cityId,
                template_id: templateId,
                zujian_name: zujian_name,
            },
            pid: 'bigc_m_yingxiao',
            uicode: '',
        })
    }

    componentDidCatch(error, info) {
        console.log('info: 红包雨', info);
        console.log('error: 红包雨', error);
    }

    componentDidMount() {
        const { GlobalOasis = {}, templateId, } = this.props;
        const { isEditor, cityId, activityId, } = GlobalOasis;
        if (isEditor) {
            const editorData = getMockData();
            this.setState({
                carouselList: editorData.carouselList,
                activityList: editorData.activityList,
                currentActivity: editorData.activityList[0],
                loading: false,
                showComponent: true,
            })
        } else {
            this.templateId = templateId;
            this.cityId = cityId;
            this.activityId = activityId;
            this.initPageData();
            // 小程序场景登录后种入cookie
            let wx_token = getGeneralUrlParam('wx_token') || '';
            if (wx_token) {
                wxSetCookie('marketing_ke_com', wx_token, 1);
            }
        }
    }

    initPageData = () => {
        Toast.loading('加载中..', 0);
        Promise.all([this.getPositionList(), this.getWinList(),]).then(([activityList = {}, winList = {},]) => {
            // console.log('winList: ', winList);
            // console.log('activityList: ', activityList);
            if (activityList && activityList.length) {
                // positionType 场次类型 1 固定时间 0 非固定时间
                let tempActivity = activityList.slice().filter(activity => activity.positionType === 1).map((nItem, idx) => {
                    nItem.id = `${nItem.lotteryInstId}_${idx}`;
                    return nItem;
                });
                // 获取非固定时间活动
                let unSetTimeActivity = activityList.slice().find(item => item.positionType === 0);
                // console.log('unSetTimeActivity: ', unSetTimeActivity);

                this.setState({
                    carouselList: winList,
                    activityList: tempActivity,
                    currentActivity: !!unSetTimeActivity ? unSetTimeActivity : tempActivity[0],
                    loading: false,
                    showComponent: tempActivity.length > 0,
                });

                this.initPlayCheck(unSetTimeActivity);
            }
        }).catch(err => {
            console.log('err: ', err);
            Toast.fail("服务繁忙，请稍后再试")
        }).finally(() => {
            setTimeout(() => {
                Toast.hide();
            }, 1000)
        });
    }

    /**
     * 初始化提示弹窗的判断逻辑
     * @param {*} condition 外部传入的条件信息
     */
    initPlayCheck = (condition) => {
        const { isEditor } = this.props.GlobalOasis
        this.setState({
            unSetTimeModal: !isEditor && !!condition
        })
    }

    /**
     * 提示弹窗模板
     */
    getPlayPopModel = () => {
        // const { isEditor } = this.props.GlobalOasis;
        this.state.unSetTimeModal && this.sendTrackWrapper(24824, 'mElementExpo', '非固定场次曝光');
        
        const _popImage = _.get(this.props, 'config.hby_entry_modal.0.url') || 'https://img.ljcdn.com/growth-activity/1598100202140.png'

        return (
            <Popbox
                visible={this.state.unSetTimeModal}
                onClose={this.removeUnsetTime}
            >
                <img className={styles.tipPop} src={_popImage} />
                <div className={styles.playBtn} onClick={this.gotoPlay}></div>
            </Popbox>
        )
    }

    /**
     * 关闭弹窗去玩红包雨
     */
    gotoPlay = () => {
        this.sendTrackWrapper(24825, 'mElementClick', '非固定场次点击');
        this.checkJoinPermission(this.state.currentActivity);
    }

    /**
     * 展示红包雨的结果
     */
    showHBYResult = async () => {
        const result = await this.requestResult();
        // 是否进行了抽奖 0 否 1 是
        const { drawStatus = 0, notHitMessage = "很抱歉抽奖次数已用光" } = result && result.extension || {};
        if (drawStatus === 0) {
            Toast.fail(notHitMessage);
            return;
        }
        this.setState({
            showRequestResult: true,
            resultData: result && result.extension,
        })
    }

    removeUnsetTime = async() => {
        this.setState({
            unSetTimeModal: false,
            redPacketMaskShow: false,
            redPacketPageShow: false,
            showRequestResult: false,
            getRedPacketNum: 0,
            processBarWidth: 180,
            currentActivity: this.state.activityList[0],
        })
    }

    closeResultModal = async() => {
        const isNeedAuth = this.state.resultData.isNeedAuth;
        if (isNeedAuth) {
            // 0：需要授权，用户选择不授权
            this.handleAuthConfirm(0);
        }else {
            this.removeUnsetTime();
        }
    }

    getHBYResult = () => {
        const { isEditor } = this.props.GlobalOasis;
        if (!this.state.showRequestResult || isEditor) return null
        // 返回结果弹窗
        // https://img.ljcdn.com/growth-activity/1612150754087.png 中奖图片
        // https://img.ljcdn.com/growth-activity/1612166372608.png 未中奖图片
        // https://img.ljcdn.com/growth-activity/1612151300586.png 按钮图片
        const { hit = false, prizeName = "", prizeImg = "", isNeedAuth = false, } = this.state.resultData
        return (
            <Popbox
                visible={this.state.showRequestResult}
                closeBtnPosition="bottom"
                onClose={this.closeResultModal}
            >
                <div className={styles.hbyResultWrap}>
                    <img className={styles.resultBg} src={prizeImg} />
                    {
                        isNeedAuth ? <React.Fragment>
                            {
                                hit && <React.Fragment>
                                    <div className={styles.hbyResult}>
                                        <div className={styles.hbyResultDesc}>
                                            <div className={styles.hbyPrizeName}>{prizeName}</div>
                                        </div>
                                        {/* <div className={styles.viewMyPrize} onClick={this.viewMyPrize}>查看我的奖品 &gt;</div> */}
                                    </div>
                                    <div className={styles.needAuthBox}>
                                        <div className={styles.authBtn} onClick={()=> this.handleAuthConfirm(1)}>开心收下</div>
                                        <div className={styles.authTip}>收下后会有专属经纪人与您联系，为您提供专业购房咨询</div>
                                    </div>
                                </React.Fragment>
                            }
                            {
                                !hit && <div className={styles.loseAward}>
                                    <div className={styles.authBtn} onClick={()=> this.handleAuthConfirm(1)}>同意授权</div>
                                    {
                                        <div className={styles.authTip}>授权会有专属经纪人与您取得联系，为您提供专业购房咨询</div>
                                    }
                                </div>
                            }
                        </React.Fragment> : <React.Fragment>
                            {
                                hit && <React.Fragment>
                                    <div className={styles.hbyResult}>
                                        <div className={styles.hbyResultDesc}>
                                            <div className={styles.hbyPrizeName}>{prizeName}</div>
                                        </div>
                                        {/* <div className={styles.viewMyPrize} onClick={this.viewMyPrize}>查看我的奖品 &gt;</div> */}
                                    </div>
                                    <div className={styles.hitAuthBtn} onClick={this.removeUnsetTime}>开心收下</div>
                                </React.Fragment>
                            }
                            {
                                !hit && <div className={styles.loseAward}>
                                    <div className={styles.authBtn} onClick={this.removeUnsetTime}>我知道了</div>
                                </div>
                            }
                        </React.Fragment>
                    }
                </div>
            </Popbox>
        )
    }

    /**
     * 查看我的奖品
     */
    viewMyPrize = () => {
        this.setState({
            showRequestResult: false
        })
        this.goToPrizePage()
    }

    /**
     * 请求中奖结果
     */
    requestResult = async () => {
        // const { userId = '' } = await bridgeUtils.getUserInfo() || {};
        const { GlobalOasis = {}, } = this.props;
        const { currentActivity, getRedPacketNum, } = this.state;
        const params = {
            activityId: this.activityId,
            cityId: this.cityId,
            id: this.templateId,
            lotteryInstId: currentActivity.lotteryInstId,
            agentId: AGENTID,
            packageNum: getRedPacketNum,
            sceneId: GlobalOasis.sceneId,
        }
        Toast.loading('开奖中...', 0);
        return fetchHBYResult(params).then(data => {
            return data;
        }).catch(err => {
            Toast.fail(err);
        }).finally(() => {
            setTimeout(() => {
                Toast.hide();
            }, 1000)
        });
    }

    /**
     * 中奖结果 授权 留咨确认
     */
    resultAuth = (flag) => {
        // const { userId = '' } = await bridgeUtils.getUserInfo() || {};
        const { GlobalOasis = {}, } = this.props;
        const { currentActivity, resultData={}, } = this.state;
        const { hit, rid, drawStatus, prizeId, prizeType, prizeName, prizeImg, notHitMessage, } = resultData;
        const params = {
            rid,
            hit,
            drawStatus,
            prizeId,
            prizeName,
            prizeImg,
            prizeType,
            notHitMessage,
            auth: flag,
            activityId: this.activityId,
            cityId: this.cityId,
            id: this.templateId,
            lotteryInstId: currentActivity.lotteryInstId,
            agentId: AGENTID,
            sceneId: GlobalOasis.sceneId,
        }
        Toast.loading('', 0);
        return hbyAuthConfirm(params).then(data => {
            return data;
        }).catch(err => {
            Toast.fail(err);
        }).finally(() => {
            setTimeout(() => {
                Toast.hide();
            }, 1000)
        });
    }

    handleAuthConfirm = async(flag) => {
        const result = await this.resultAuth(flag);
        const { confirmStatus, message='' } = result || {};
        if (confirmStatus != 1) {
            Toast.fail(message);
        }
        this.removeUnsetTime();
    }

    getPositionList = () => {
        const params = {
            activityId: this.activityId,
            cityId: this.cityId,
            id: this.templateId,
        }
        return fetchActivityList(params).then(data => {
            return data;
        }).catch(err => {
            Toast.fail(err);
        });
    }

    getWinList = () => {
        const params = {
            activityId: this.activityId,
            cityId: this.cityId,
            id: this.templateId,
        }
        return fetchWinList(params).then(data => {
            return data;
        }).catch(err => {
            Toast.fail(err);
        });
    }

    checkJoinPermission = (activity) => {
        // if (activity && activity.positionStatus === POSITIONFINISH) {
        //     return;
        // }
        Toast.loading('', 0);
        const { GlobalOasis = {}, } = this.props;
        const { activityList, } = this.state;
        const params = {
            activityId: this.activityId,
            cityId: this.cityId,
            id: this.templateId,
            lotteryInstId: activity.lotteryInstId,
        }
        return checkHbyPermission(params).then(data => {
            // console.log('checkHbyPermission: ', data);
            if (data && data.code === '40001') {
                // 未登录跳转登录
                goLogin({
                    isApp: GlobalOasis.isApp,
                    isMini: GlobalOasis.isMini,
                });
                return;
            }
            if (data && data.code === '20000' && data.data) {
                // 跳转参与活动
                if (activity.positionType === POSITIONUNSETTIME) {
                    this.setState({
                        unSetTimeModal: false,
                    })
                }
                this.gameStart();
            } else {
                // 活动已结束
                Toast.fail(data.message || "活动已结束~");
                // if (activity.positionType === POSITIONSETTIME) {
                //     let tempActivity = activityList.slice().map(item => {
                //         if (item.id === activity.id) {
                //             return {
                //                 ...item,
                //                 remindStatus: 1,
                //                 positionStatus: 0,
                //             };
                //         }
                //         return {...item};
                //     })
                //     this.setState({
                //         currentActivity: { ...activity, remindStatus: 1, positionStatus: 0},
                //         activityList: [...tempActivity],
                //     })
                // }
                // if (activity.positionType === POSITIONUNSETTIME) {
                //     this.setState({
                //         currentActivity: { ...activity, remindStatus: 1, positionStatus: 0},
                //     })
                // }
            }
        }).catch(err => {
            console.log('err: checkHbyPermission', err);
            Toast.fail(err);
        }).finally(() => {
            setTimeout(() => {
                Toast.hide();
            }, 1000)
        });
    }

    setActivityReminder = (activity) => {
        if (activity && activity.remindStatus) {//已设置
            return;
        }

        const { GlobalOasis = {}, config = {}, } = this.props;
        const { hby_remind_track = "设置提醒", } = config;
        this.sendTrackWrapper(24825, 'mElementClick', hby_remind_track);
        Toast.loading('', 0);
        const { activityList, } = this.state;
        const params = {
            activityId: this.activityId,
            cityId: this.cityId,
            id: this.templateId,
            startTime: activity.startTime,
        }
        return setHbyActivityReminder(params).then(data => {
            // console.log('setHbyActivityReminder: ', data);
            if (data && data.code === '40001') {
                // 未登录跳转登录
                goLogin({
                    isApp: GlobalOasis.isApp,
                    isMini: GlobalOasis.isMini,
                });
                return;
            }
            if (data && data.code === '20000' && !!data.data) {
                // 活动提醒设置成功
                Toast.success("设置成功，我们将在开场前三分钟给您发送短信~");
                if (activity.positionType === POSITIONSETTIME) {
                    let tempActivity = activityList.slice().map(item => {
                        if (item.id === activity.id) {
                            return {
                                ...item,
                                remindStatus: 1,
                            }
                        }
                        return { ...item };
                    })
                    this.setState({
                        currentActivity: { ...activity, remindStatus: 1 },
                        activityList: [...tempActivity],
                    })
                }
            } else {
                Toast.fail(data.message || '服务繁忙，请稍后再试~');
            }
        }).catch(err => {
            console.log('err: setHbyActivityReminder', err);
            Toast.fail(err);
        }).finally(() => {
            setTimeout(() => {
                Toast.hide();
            }, 2000)
        });
    }

    handleJoinActivity = (activity) => () => {
        const { isEditor } = this.props.GlobalOasis
        if (isEditor) {
            return;
        }
        switch (activity.positionStatus) {
            // 已结束
            case POSITIONFINISH:
                return;
            // 进行中
            case POSITIONRUNNING:
                this.checkJoinPermission(activity);
                break;
            // 即将开始
            case POSITIONUPCOMING:
                this.setActivityReminder(activity);
                break;
            default:
                break;
        }
    }

    handleSelectedActivity = (activity) => () => {
        const { isEditor } = this.props.GlobalOasis
        if (isEditor) {
            return;
        }
        this.setState({
            currentActivity: { ...activity },
        })
        // this.gameStart();
    }

    goToPrizePage = () => {
        const { isEditor } = this.props.GlobalOasis
        if (isEditor) {
            return;
        }
        const { processEnv, } = window._GLOBAL_DATA;
        if (processEnv === 'development' || processEnv === 'testing') {
            location.href = 'http://activity-node.mpd-test03.cto.test.ke.com/prize/list';
        } else {
            location.href = 'https://marketing.ke.com/prize/list';
        }
    }

    loadImage = (src) => {
        return new Promise((res, rej) => {
            const obj_img = new Image();
            obj_img.onload = () => {
                res('img load: success: ');
            }
            obj_img.onerror = () => {
                rej('img load: error: ');
            }
            obj_img.src = src;
        })
    }

    preloadActivityAssets = async () => {
        const imgs = PreloadImg.map((src, idx) => {
            return this.loadImage(src);
        })
        return Promise.all(imgs);
    }

    warmUpCountDown = (count) => {
        clearTimeout(this.warmUpTimer);

        this.warmUpTimer = setTimeout(() => {
            count--;
            if (count <= 0) {
                this.setState({
                    warmUpShow: false,
                    redPacketPageShow: true,
                }, () => {
                    this.startRedPacketRain();
                    clearTimeout(this.warmUpTimer);
                })
                return;
            }
            this.setState({
                warmUpTipsImg: WARMUPIMGMAP[count],
            }, () => {
                this.warmUpCountDown(count);
            })
        }, 600);
    }

    handleRedPacketClick = (packet) => {
        if (packet.selected) {
            return;
        }

        const { redPackets, getRedPacketNum, } = this.state;
        const temp_redpackets = redPackets.slice().map(item => {
            if (item.id === packet.id) {
                item.selected = true;
                return item;
                // return {
                //     ...item,
                //     selected: true,
                // };
            }
            return {
                ...item,
            };
        })
        this.setState({
            // redPackets: [
            //     ...temp_redpackets,
            // ],
            getRedPacketNum: getRedPacketNum + 1,
        })
    }

    processPlaying = (time, perWidth) => {
        const { currentActivity, processBarWidth, } = this.state;
        clearTimeout(this.processTimer);
        time--;
        if (time < 0) {
            // 游戏结束
            this.gameOver();
            return;
        }
        this.processTimer = setTimeout(() => {
            this.setState({
                currentActivity: {
                    ...currentActivity,
                    countDown: time,
                },
                processBarWidth: processBarWidth - perWidth < 0 ? 0 : processBarWidth - perWidth,
            }, () => {
                this.processPlaying(time, perWidth);
            })
        }, 1000);
    }

    rainPlaying = (packets) => () => {
        this.setState({
            redPackets: [
                ...packets,
            ]
        }, () => {
            const temp_redpackets = this.state.redPackets.slice().map(packet => {
                packet.x += packet.xSpeed;
                packet.y += packet.ySpeed;
                if (packet.y >= this.winH) {
                    packet.y = 0;
                    packet.selected = false;
                }
                if (packet.x + this.redPacketWidth <= 0) {
                    packet.x = this.winW - this.redPacketWidth;
                    packet.selected = false;
                }
                return packet;
            })
            this.animation = window.requestAnimationFrame && window.requestAnimationFrame(this.rainPlaying(temp_redpackets));
        })
    }

    creatRedPacket = () => {
        let temp_redpackets = [];
        for (let i = 0; i < this.redPacketTotal; i++) {
            const startX = Math.floor(Math.random() * this.winW);
            const startY = Math.floor(Math.random() * this.winH);
            temp_redpackets.push({
                x: startX,
                y: startY,
                xSpeed: -1,
                ySpeed: 1 * Math.random() + 6,
                selected: false,
                tip: '+1 厉害极了',
                id: new Date().getTime() + i,
                zIndex: (i + 1) * 3,
            });
        }
        this.setState({
            redPacketShow: true,
        })
        this.rainPlaying(temp_redpackets)();
    }

    gameOver = () => {
        window.cancelAnimationFrame && window.cancelAnimationFrame(this.animation);
        this.showHBYResult();
        this.setState({
            redPacketShow: false,
            // getRedPacketNum: 0,
            // processBarWidth: 180,
        })
    }

    gameStart = async () => {
        await this.preloadActivityAssets();
        this.setState({
            redPacketMaskShow: true,
            warmUpShow: true,
        }, () => {
            const { hby_packet_page_track = "抢红包页面", } = this.props.config || {};
            this.sendTrackWrapper(24824, 'mElementExpo', hby_packet_page_track);
            // this.sendTrackWrapper(24825, 'mElementClick', hby_packet_page_track);
            this.warmUpCountDown(this.warmUpCount);
        })
    }

    startRedPacketRain = () => {
        // 1.时间变化 2.进度条变化 3.红包雨
        const { currentActivity, processBarWidth = 180, } = this.state;
        const countTime = currentActivity && currentActivity.countDown || 0;
        // const processBarWidth = 180;
        const perWidth = processBarWidth / countTime;
        this.processPlaying(countTime, perWidth);
        this.creatRedPacket();
    }

    render() {
        const {
            config,
            GlobalOasis,
        } = this.props;
        const {
            carouselList = [], activityList = [], currentActivity = {}, loading = true,
            unSetTimeModal, showComponent, redPacketMaskShow, redPacketPageShow, warmUpTipsImg,
            warmUpShow, getRedPacketNum, processBarWidth, redPackets = [], redPacketShow,
        } = this.state;
        const { name_list_content = "", hby_comp_color = {}, name_list_show  } = config;
        const { comp_bg = "#900300", comp_border = "#FF5143" } = hby_comp_color || {};
        let carousel_list = carouselList || [];
        // if (carouselList && carouselList.length >= 5) {
        //     // 跑马灯真实数据 >= 5条时展示真实数据
        //     carousel_list = carouselList
        // }
        if (name_list_show && carousel_list.length < 5) {
            // 配置了跑马灯假数据的情况
            carousel_list = name_list_content.split('；').slice(0, -1).map((list, idx) => {
                const _list = _.trim(list);
                const clist = _list.split('，') || [];
                const ucid = (idx + 1) * 10000;
                const phone = clist[0];
                const prizeName = clist[1];
                return {
                    ucid,
                    phone,
                    prizeId: 13031,
                    prizeName,
                }
            }) || []
        }
        // console.log('carousel_list: ', carousel_list);
        // console.log('currentActivity: ', currentActivity);
        // console.log('unSetTimeModal: ---', unSetTimeModal);
        const { countSize } = GlobalOasis.utils;
        const date_today = moment(new Date()).get('date');

        const style = reactCSS({
            default: {
                container: {
                    width: countSize(375),
                },
                activityContent: {
                    background: comp_bg,
                    borderColor: comp_border,
                },
                activityEntryBanner: {
                    width: countSize(328),
                    height: countSize(63),
                    backgroundImage: `url(${currentActivity.positionPic || "https://img.ljcdn.com/growth-activity/1597832529566.png"})`,
                    backgroundRepeat: 'no-repeat',
                    backgroundSize: '100% 100%',
                },
                warmUpTips: {
                    backgroundImage: `url(${warmUpTipsImg || "https://img.ljcdn.com/growth-activity/1598012765024.png"})`,
                    backgroundRepeat: 'no-repeat',
                    backgroundSize: '100% 100%',
                },
                redPacketMask: {
                    width: countSize(375),
                },
                processBar: {
                    width: `${processBarWidth}px`,
                },
                activeItem: {
                    background: `url('${_.get(config, 'hby_session_active.0.url') || ActiveItemImage}') 0 0/100% no-repeat`,
                    backgroundSize: '100%'
                },
                normalItem: {
                    background: `url('${_.get(config, 'hby_session_normal.0.url')}') 0 0/100% no-repeat`,
                    backgroundSize: '100%'
                }
            },
        });

        return <React.Fragment>
            {showComponent && <div style={style.container} className={styles.pageContainer}>
                {
                    !loading && <React.Fragment>
                        {/* <div className={styles.hbyBanner}></div> */}
                        <div className={styles.activityField}>
                            <div className={styles.activityHeader}>
                                <div className={styles.carouselList}>
                                    {
                                        (carousel_list && carousel_list.length > 0) ? (
                                            <Slider
                                                className={styles.hby_Slider}
                                                vertical
                                                dots={false}
                                                arrows={false}
                                                autoplay
                                                autoplaySpeed={1500}
                                            >
                                                {
                                                    carousel_list.map((item, index) => {
                                                        return <div className={styles.carouselItem} key={`${item.ucid}_${index}`}>
                                                            <span>恭喜</span>{item.phone}获得{item.prizeName}
                                                        </div>
                                                    })
                                                }
                                            </Slider>
                                        ) : null
                                    }

                                </div>
                                <div className={styles.prizeEntry} onClick={this.goToPrizePage}>查看我的奖品</div>
                            </div>
                            <div style={style.activityContent} className={styles.activityContent}>
                                <div className={styles.activityWrapBox}>
                                    <div className={styles.activityWrap}>
                                        {
                                            activityList.map((activity, index) => {
                                                let start_time = moment(activity.startTime).format('HH:mm');
                                                let date_activity = moment(activity.startTime).get('date');
                                                let tomorrow_flag = date_activity - 1 >= date_today;

                                                return <div key={activity.id}
                                                    onClick={this.handleSelectedActivity(activity)}
                                                    className={activity.id === currentActivity.id ? styles.activityItem + ' ' + styles.active : styles.activityItem}
                                                    style={activity.id === currentActivity.id ? style.activeItem : style.normalItem}
                                                >
                                                    <div className={styles.itemTime}>{start_time}</div>
                                                    <div className={styles.itemDesc}>
                                                        {
                                                            activity.positionStatus === POSITIONRUNNING ? '进行中' : (activity.positionStatus === POSITIONUPCOMING ? (tomorrow_flag ? '明天开场' : '即将开始') : '已结束')
                                                        }
                                                    </div>
                                                </div>
                                            })
                                        }
                                    </div>
                                </div>
                                <div style={style.activityEntryBanner} className={styles.activityEntry}
                                    onClick={currentActivity.positionStatus === POSITIONRUNNING && this.handleJoinActivity(currentActivity)}
                                >
                                    <div
                                        className={currentActivity.positionStatus === POSITIONRUNNING ? styles.entryBtn + ' ' + styles.running : (
                                            currentActivity.positionStatus === POSITIONUPCOMING ? (styles.entryBtn + ' ' + (currentActivity.remindStatus ? styles.remindDone : styles.upcoming)) : (
                                                styles.entryBtn + ' ' + styles.finish
                                            )
                                        )}
                                        onClick={currentActivity.positionStatus != POSITIONRUNNING && this.handleJoinActivity(currentActivity)}></div>
                                </div>
                            </div>
                        </div>
                    </React.Fragment>
                }
                {this.getPlayPopModel()}
                {this.getHBYResult()}
                {
                    redPacketMaskShow && <div style={style.redPacketMask} className={styles.redPacketMask}>
                        {
                            warmUpShow && <div className={styles.warmUp}>
                                <div className={styles.warmUpBanner}></div>
                                <div style={style.warmUpTips} className={styles.warmUpTips}></div>
                            </div>
                        }
                        {
                            redPacketPageShow && <div className={styles.redPacketPage}>
                                <div className={styles.redPacketTimer}>
                                    <div className={styles.redPacketNum}>点中红包：{getRedPacketNum}个</div>
                                    <div className={styles.timeClock}>{currentActivity.countDown}<span style={{ fontSize: '18px', marginLeft: '1px' }}>s</span></div>
                                    <div style={style.processBar} className={styles.processBar}>
                                        <div className={styles.processBarImg}></div>
                                    </div>
                                </div>
                                {
                                    redPacketShow && redPackets.map((packet, index) => {
                                        return <RedPacket handleRedPacketClick={this.handleRedPacketClick} key={packet.id} options={{ ...packet }} />
                                    })
                                }
                            </div>
                        }
                    </div>
                }
            </div>}
        </React.Fragment>
    }
}