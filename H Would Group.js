(function () {
  "use strict";

  const DEFAULT_OPTS = {
    removeTabMall: true,
    removeTabService: true,
    removeTabMember: true,
    removeSearchWord: true,
    removeHomeNewGuest: true,
    removeHomeQuickEntry: true,
    removeHomeMember: true,
    removeHomeActivity: true,
    removeHomeBrand: true,
    removeHomeAbout: true,
    removeMeTools: true,
    removeDetailRecommend: true,
  };

  const FORCE_REFRESH_CFGS = {
    tabbarConfig_45: true,
    HomeConfig_45: true,
    PersonalConfig: true,
    memberCenterMarketingConfig: true,
  };

  function toBool(val, fallback) {
    if (typeof val === "boolean") return val;
    if (typeof val === "number") return val !== 0;
    if (typeof val === "string") {
      const s = val.trim().toLowerCase();
      if (s === "false" || s === "0" || s === "no" || s === "off") return false;
      if (s === "true" || s === "1" || s === "yes" || s === "on") return true;
    }
    return fallback;
  }

  function parseOptions() {
    const opts = Object.assign({}, DEFAULT_OPTS);
    if (typeof $argument === "undefined" || $argument === null) return opts;
    if (typeof $argument === "object") {
      for (const k in DEFAULT_OPTS) {
        if (Object.prototype.hasOwnProperty.call($argument, k)) {
          opts[k] = toBool($argument[k], DEFAULT_OPTS[k]);
        }
      }
      return opts;
    }
    if (typeof $argument === "string") {
      const trimmed = $argument.trim();
      if (!trimmed) return opts;
      if (trimmed[0] === "{") {
        try {
          const parsed = JSON.parse(trimmed);
          for (const k in DEFAULT_OPTS) {
            if (Object.prototype.hasOwnProperty.call(parsed, k)) {
              opts[k] = toBool(parsed[k], DEFAULT_OPTS[k]);
            }
          }
          return opts;
        } catch (e) {}
      }
      const pairs = trimmed.split("&");
      for (let i = 0; i < pairs.length; i++) {
        const idx = pairs[i].indexOf("=");
        if (idx <= 0) continue;
        const k = pairs[i].slice(0, idx).trim();
        const v = pairs[i].slice(idx + 1).trim();
        if (Object.prototype.hasOwnProperty.call(DEFAULT_OPTS, k)) {
          opts[k] = toBool(v, DEFAULT_OPTS[k]);
        }
      }
    }
    return opts;
  }

  function handleStaticConfigRequest() {
    if (typeof $request === "undefined" || !$request || typeof $request.body !== "string") {
      $done({});
      return;
    }
    let bodyObj;
    try {
      bodyObj = JSON.parse($request.body);
    } catch (e) {
      $done({});
      return;
    }
    if (bodyObj && FORCE_REFRESH_CFGS[bodyObj.cfgCode] && bodyObj.cfgVersion) {
      bodyObj.cfgVersion = "";
      $done({ body: JSON.stringify(bodyObj) });
      return;
    }
    $done({});
  }

  function handleTabbarConfig(obj, opts) {
    if (!obj.content || !Array.isArray(obj.content.tabbar)) return false;
    let modified = false;

    if (Array.isArray(obj.content.guideToast) && obj.content.guideToast.length > 0) {
      obj.content.guideToast = [];
      modified = true;
    }

    const before = obj.content.tabbar.length;
    obj.content.tabbar = obj.content.tabbar.filter(function (item) {
      if (!item || !item.attributes) return true;
      const type = String(item.attributes.type || "");
      const name = String(item.attributes.tabName || "");
      if (opts.removeTabMall && (type === "5" || name === "商城" || name === "逛逛")) {
        return false;
      }
      if (opts.removeTabService && (type === "2" || name === "服务")) {
        return false;
      }
      if (opts.removeTabMember && (type === "6" || name === "华住号" || (name === "会员" && type !== "4"))) {
        return false;
      }
      return true;
    });

    if (obj.content.tabbar.length !== before) modified = true;
    return modified;
  }

  function handleHomeConfig(obj, opts) {
    if (!obj.content || !Array.isArray(obj.content.components)) return false;
    let modified = false;
    const next = [];

    for (let i = 0; i < obj.content.components.length; i++) {
      const item = obj.content.components[i];
      const t = item && item.attributes && item.attributes.type;

      if (t === "dynamic_banner") {
        modified = true;
        continue;
      }
      if (opts.removeHomeNewGuest && t === "dynamic_coupon_notice") {
        modified = true;
        continue;
      }
      if (
        opts.removeHomeQuickEntry &&
        (t === "dynamic_function_btn" ||
          t === "dynamic_function_position" ||
          t === "dynamic_function_btn_harmony" ||
          t === "dynamic_function_btn_xcx")
      ) {
        modified = true;
        continue;
      }
      if (
        opts.removeHomeMember &&
        (t === "dynamic_member_group" || t === "dynamic_member_group_new")
      ) {
        modified = true;
        continue;
      }
      if (opts.removeHomeActivity && t === "dynamic_selection_group") {
        modified = true;
        continue;
      }
      if (opts.removeHomeAbout && t === "dynamic_huazhuWorld_group") {
        modified = true;
        continue;
      }
      if (t === "dynamic_brand_group" && opts.removeHomeBrand) {
        modified = true;
        continue;
      }
      if (t === "dynamic_brand_zone_group") {
        if (opts.removeHomeBrand && opts.removeHomeAbout) {
          modified = true;
          continue;
        }
        if (opts.removeHomeAbout && item.attributes.data && item.attributes.data.footer) {
          delete item.attributes.data.footer;
          modified = true;
        }
      }
      next.push(item);
    }

    if (modified) obj.content.components = next;
    return modified;
  }

  function handlePersonalConfig(obj, opts) {
    if (!obj.content || typeof obj.content !== "object") return false;
    let modified = false;

    if (Array.isArray(obj.content.middleBanner) && obj.content.middleBanner.length > 0) {
      obj.content.middleBanner = [];
      modified = true;
    }

    if (opts.removeMeTools) {
      if (Array.isArray(obj.content.usualTools) && obj.content.usualTools.length > 0) {
        obj.content.usualTools = [];
        modified = true;
      }
      if (Array.isArray(obj.content.usualToolsIndex) && obj.content.usualToolsIndex.length > 0) {
        obj.content.usualToolsIndex = [];
        modified = true;
      }
      if (Array.isArray(obj.content.usualToolsNew) && obj.content.usualToolsNew.length > 0) {
        obj.content.usualToolsNew = [];
        modified = true;
      }
    }

    return modified;
  }

  function handleMemberMarketingConfig(obj) {
    if (!obj.content || typeof obj.content !== "object") return false;
    let modified = false;
    if (Array.isArray(obj.content.middleBanner) && obj.content.middleBanner.length > 0) {
      obj.content.middleBanner = [];
      modified = true;
    }
    return modified;
  }

  function handleResponse() {
    if (
      typeof $response === "undefined" ||
      !$response ||
      typeof $response.body !== "string" ||
      !$response.body
    ) {
      $done({});
      return;
    }

    const url = (typeof $request !== "undefined" && $request && $request.url) || "";
    let obj;
    try {
      obj = JSON.parse($response.body);
    } catch (e) {
      $done({});
      return;
    }

    const opts = parseOptions();
    let modified = false;

    if (url.indexOf("/start/getAppStartPage") !== -1) {
      if (obj.content !== undefined && obj.content !== null) {
        delete obj.content;
        modified = true;
      }
    } else if (url.indexOf("/notice/getAppPopupNotifyAlert") !== -1) {
      obj.content = { isAlert: false };
      modified = true;
    } else if (url.indexOf("/notice/getMemberCenterAlert") !== -1) {
      if (obj.content && typeof obj.content === "object") {
        obj.content.isAlert = false;
        modified = true;
      }
    } else if (url.indexOf("/rightAndInterest/getTabbarPop") !== -1) {
      if (obj.content && typeof obj.content === "object") {
        obj.content.havePop = false;
        obj.content.popContent = "";
        obj.content.popImageUrl = "";
        modified = true;
      }
    } else if (url.indexOf("/login/secNumVerify/guidePopup") !== -1) {
      if (obj.content && typeof obj.content === "object") {
        obj.content.showPopup = false;
        modified = true;
      }
    } else if (url.indexOf("/api/ma/v1/callback/client/popUp/list") !== -1) {
      if (obj.data !== null) {
        obj.data = null;
        modified = true;
      }
    } else if (url.indexOf("/hotels/ad/getHotelListNoticeMerge") !== -1) {
      obj.content = { hotelListShowBanner: false };
      modified = true;
    } else if (url.indexOf("/hotels/ad/getHotelListNotice") !== -1) {
      obj.content = {};
      modified = true;
    } else if (url.indexOf("/home/getHomeLoinBanner") !== -1) {
      if (Array.isArray(obj.content) && obj.content.length > 0) {
        obj.content = [];
        modified = true;
      }
    } else if (url.indexOf("/rightAndInterest/getLoinBanner") !== -1) {
      if (obj.content && Array.isArray(obj.content.generalBannerList) && obj.content.generalBannerList.length > 0) {
        obj.content.generalBannerList = [];
        modified = true;
      }
    } else if (url.indexOf("/frontconf/tabbarconfig_45/") !== -1) {
      modified = handleTabbarConfig(obj, opts);
    } else if (url.indexOf("/frontconf/homeconfig_45/") !== -1) {
      modified = handleHomeConfig(obj, opts);
    } else if (url.indexOf("/frontconf/personalconfig/") !== -1) {
      modified = handlePersonalConfig(obj, opts);
    } else if (url.indexOf("/frontconf/membercentermarketingconfig/") !== -1) {
      modified = handleMemberMarketingConfig(obj);
    } else if (url.indexOf("/hotels/hotel/search/defaultword") !== -1) {
      if (opts.removeSearchWord && Array.isArray(obj.content) && obj.content.length > 0) {
        obj.content = [];
        modified = true;
      }
    } else if (url.indexOf("/home/queryNewNotice") !== -1) {
      if (opts.removeHomeNewGuest && obj.content !== null && obj.content !== undefined) {
        obj.content = null;
        modified = true;
      }
    } else if (url.indexOf("/home/v2/queryMemberRight") !== -1) {
      if (opts.removeHomeMember && obj.content !== null && obj.content !== undefined) {
        obj.content = null;
        modified = true;
      }
    } else if (url.indexOf("/home/querySelectHotel") !== -1) {
      if (opts.removeHomeActivity && obj.content && Object.keys(obj.content).length > 0) {
        obj.content = {};
        modified = true;
      }
    } else if (url.indexOf("/home/queryHotelBrand") !== -1) {
      if (opts.removeHomeBrand && Array.isArray(obj.content) && obj.content.length > 0) {
        obj.content = [];
        modified = true;
      }
    } else if (url.indexOf("/v2/hotels/hotelDetail/getMergeDetail") !== -1) {
      if (opts.removeDetailRecommend && obj.content && obj.content.recommendedHotels) {
        if (
          Array.isArray(obj.content.recommendedHotels) &&
          obj.content.recommendedHotels.length > 0
        ) {
          obj.content.recommendedHotels = [];
          modified = true;
        } else if (
          Array.isArray(obj.content.recommendedHotels.recommendedHotels) &&
          obj.content.recommendedHotels.recommendedHotels.length > 0
        ) {
          obj.content.recommendedHotels.recommendedHotels = [];
          modified = true;
        }
      }
    }

    if (!modified) {
      $done({});
      return;
    }

    $done({ body: JSON.stringify(obj) });
  }

  try {
    if (typeof $response === "undefined") {
      handleStaticConfigRequest();
    } else {
      handleResponse();
    }
  } catch (err) {
    console.log("[HuazhuClean] Error: " + err);
    $done({});
  }
})();
