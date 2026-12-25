export const popular = '北京 上海 广州 深圳 杭州 成都 南京 武汉 西安 苏州 重庆 长沙'.split(' ');

const names = `
阿坝aBa 阿克苏aKeSu 阿拉尔aLaEr 阿拉善aLaShan 阿勒泰aLeTai 阿里aLi 安康anKang 安庆anQing 安顺anShun 安阳anYang 鞍山anShan 澳门aoMen
巴彦淖尔baYanNaoEr 巴音郭楞baYinGuoLeng 巴中baZhong 白城baiCheng 白山baiShan 白银baiYin 百色baiSe 蚌埠bengBu 保定baoDing 宝鸡baoJi 保山baoShan 包头baoTou 北海beiHai 北京beiJing 北屯beiTun 本溪benXi 毕节biJie 滨州binZhou 博尔塔拉boErTaLa 亳州boZhou
沧州cangZhou 昌都changDu 昌吉changJi 长春changChun 长沙changSha 长治changZhi 常德changDe 常熟changShu 常州changZhou 潮州chaoZhou 承德chengDe 成都chengDu 郴州chenZhou 赤峰chiFeng 池州chiZhou 重庆chongQing 崇左chongZuo 楚雄chuXiong 滁州chuZhou 慈溪ciXi
大理daLi 大连daLian 大庆daQing 大同daTong 大兴安岭daXingAnLing 达州daZhou 丹东danDong 儋州danZhou 德宏deHong 德阳deYang 德州deZhou 迪庆diQing 定西dingXi 东莞dongGuan 东营dongYing 鄂尔多斯eErDuoSi 鄂州eZhou 恩施enShi
防城港fangChengGang 佛山foShan 抚顺fuShun 抚州fuZhou 福州fuZhou 阜新fuXin 阜阳fuYang
甘南ganNan 甘孜ganZi 赣州ganZhou 高雄gaoXiong 广安guangAn 广元guangYuan 广州guangZhou 贵港guiGang 贵阳guiYang 桂林guiLin 果洛guoLuo 固原guYuan
哈尔滨haErBin 哈密haMi 海北haiBei 海东haiDong 海口haiKou 海南州haiNanZhou 海西haiXi 邯郸hanDan 汉中hanZhong 杭州hangZhou 合肥heFei 河池heChi 鹤壁heBi 鹤岗heGang 河源heYuan 菏泽heZe 贺州heZhou 和田heTian 衡水hengShui 衡阳hengYang 红河hongHe 呼和浩特huHeHaoTe 呼伦贝尔huLunBeiEr 湖州huZhou 葫芦岛huLuDao 淮安huaiAn 淮北huaiBei 淮南huaiNan 怀化huaiHua 黄冈huangGang 黄南huangNan 黄山huangShan 黄石huangShi 惠州huiZhou 黑河heiHe
吉安jiAn 吉林jiLin 济南jiNan 济宁jiNing 济源jiYuan 佳木斯jiaMuSi 嘉兴jiaXing 嘉峪关jiaYuGuan 江门jiangMen 江阴jiangYin 焦作jiaoZuo 揭阳jieYang 金昌jinChang 金华jinHua 锦州jinZhou 晋城jinCheng 晋中jinZhong 景德镇jingDeZhen 荆门jingMen 荆州jingZhou 九江jiuJiang 酒泉jiuQuan 鸡西jiXi
喀什kaShi 开封kaiFeng 克拉玛依keLaMaYi 克孜勒苏keZiLeSu 昆明kunMing 昆山kunShan
拉萨laSa 来宾laiBin 兰州lanZhou 廊坊langFang 乐山leShan 丽江liJiang 丽水liShui 连云港lianYunGang 凉山liangShan 辽阳liaoYang 辽源liaoYuan 聊城liaoCheng 临沧linCang 临汾linFen 临夏linXia 临沂linYi 林芝linZhi 柳州liuZhou 六安luAn 六盘水liuPanShui 龙岩longYan 陇南longNan 娄底louDi 泸州luZhou 吕梁lvLiang 洛阳luoYang 漯河luoHe
马鞍山maAnShan 茂名maoMing 眉山meiShan 梅州meiZhou 绵阳mianYang 牡丹江muDanJiang
那曲naQu 南昌nanChang 南充nanChong 南京nanJing 南宁nanNing 南平nanPing 南通nanTong 南阳nanYang 内江neiJiang 宁波ningBo 宁德ningDe 怒江nuJiang
攀枝花panZhiHua 盘锦panJin 平顶山pingDingShan 平凉pingLiang 萍乡pingXiang 莆田puTian 濮阳puYang 普洱puEr
七台河qiTaiHe 齐齐哈尔qiQiHaEr 黔东南qianDongNan 黔南qianNan 黔西南qianXiNan 潜江qianJiang 钦州qinZhou 秦皇岛qinHuangDao 青岛qingDao 清远qingYuan 庆阳qingYang 曲靖quJing 衢州quZhou 泉州quanZhou
日喀则riKaZe 日照riZhao
三门峡sanMenXia 三明sanMing 三沙sanSha 三亚sanYa 山南shanNan 上海shangHai 商洛shangLuo 商丘shangQiu 上饶shangRao 汕头shanTou 汕尾shanWei 韶关shaoGuan 邵阳shaoYang 绍兴shaoXing 沈阳shenYang 深圳shenZhen 石河子shiHeZi 石家庄shiJiaZhuang 石嘴山shiZuiShan 十堰shiYan 双鸭山shuangYaShan 朔州shuoZhou 四平siPing 松原songYuan 苏州suZhou 宿迁suQian 宿州suZhou 绥化suiHua 随州suiZhou 遂宁suiNing
塔城taCheng 台北taiBei 台中taiZhong 台南taiNan 台州taiZhou 泰安taiAn 泰州taiZhou 太原taiYuan 唐山tangShan 天津tianJin 天门tianMen 天水tianShui 铁岭tieLing 通化tongHua 通辽tongLiao 铜川tongChuan 铜陵tongLing 铜仁tongRen 吐鲁番tuLuFan
威海weiHai 潍坊weiFang 渭南weiNan 文山wenShan 温州wenZhou 乌海wuHai 乌兰察布wuLanChaBu 乌鲁木齐wuLuMuQi 无锡wuXi 芜湖wuHu 吴忠wuZhong 梧州wuZhou 武汉wuHan 武威wuWei
西安xiAn 西宁xiNing 西双版纳xiShuangBanNa 锡林郭勒xiLinGuoLe 厦门xiaMen 仙桃xianTao 咸宁xianNing 咸阳xianYang 香港xiangGang 湘潭xiangTan 湘西xiangXi 襄阳xiangYang 孝感xiaoGan 新乡xinXiang 新余xinYu 忻州xinZhou 信阳xinYang 邢台xingTai 兴安xingAn 徐州xuZhou 许昌xuChang 宣城xuanCheng
雅安yaAn 延安yanAn 延边yanBian 盐城yanCheng 烟台yanTai 阳江yangJiang 阳泉yangQuan 扬州yangZhou 宜宾yiBin 宜昌yiChang 宜春yiChun 义乌yiWu 益阳yiYang 伊春yiChun 伊犁yiLi 银川yinChuan 鹰潭yingTan 营口yingKou 永州yongZhou 榆林yuLin 玉林yuLin 玉树yuShu 玉溪yuXi 岳阳yueYang 云浮yunFu 运城yunCheng
枣庄zaoZhuang 湛江zhanJiang 张家港zhangJiaGang 张家界zhangJiaJie 张家口zhangJiaKou 张掖zhangYe 漳州zhangZhou 昭通zhaoTong 肇庆zhaoQing 镇江zhenJiang 郑州zhengZhou 中山zhongShan 中卫zhongWei 周口zhouKou 舟山zhouShan 珠海zhuHai 株洲zhuZhou 驻马店zhuMaDian 淄博ziBo 自贡ziGong 资阳ziYang 遵义zunYi`;

export const catalog = names.trim().split(/\s+/).map(entry => {
  const split = entry.search(/[a-z]/);
  const spelling = entry.slice(split);
  const initials = spelling[0] + spelling.slice(1).replace(/[a-z]/g, '').toLowerCase();
  return {name:entry.slice(0,split), pinyin:spelling.toLowerCase(), initials};
}).sort((left,right) => left.pinyin.localeCompare(right.pinyin,'en'));

export function matchingCities(query) {
  const term = query.trim().toLowerCase().replace(/[\s']/g,'').replace(/市$/, '');
  return catalog.filter(city => city.name.includes(term) || city.pinyin.startsWith(term) || city.initials.startsWith(term));
}
