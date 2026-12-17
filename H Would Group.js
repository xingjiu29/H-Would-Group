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

  const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
  const CFG_STORE_PREFIX = "hz_clean_cfg_v3_";
  const BODY_STORE_PREFIX = "hz_clean_body_v3_";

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

  function utf8Bytes(str) {
    const out = [];
    for (let i = 0; i < str.length; i++) {
      let c = str.charCodeAt(i);
      if (c < 0x80) {
        out.push(c);
      } else if (c < 0x800) {
        out.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
      } else if (c >= 0xd800 && c <= 0xdbff && i + 1 < str.length) {
        const next = str.charCodeAt(i + 1);
        if (next >= 0xdc00 && next <= 0xdfff) {
          c = 0x10000 + ((c - 0xd800) << 10) + (next - 0xdc00);
          i++;
          out.push(
            0xf0 | (c >> 18),
            0x80 | ((c >> 12) & 0x3f),
            0x80 | ((c >> 6) & 0x3f),
            0x80 | (c & 0x3f)
          );
        } else {
          out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
        }
      } else {
        out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
      }
    }
    return out;
  }

  const MD5_S = [
    7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
    5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
    4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
    6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
  ];
  const MD5_K = [
    0xd76aa478, 0xe8c7b756, 0x242070db, 0xc1bdceee, 0xf57c0faf, 0x4787c62a, 0xa8304613, 0xfd469501,
    0x698098d8, 0x8b44f7af, 0xffff5bb1, 0x895cd7be, 0x6b901122, 0xfd987193, 0xa679438e, 0x49b40821,
    0xf61e2562, 0xc040b340, 0x265e5a51, 0xe9b6c7aa, 0xd62f105d, 0x02441453, 0xd8a1e681, 0xe7d3fbc8,
    0x21e1cde6, 0xc33707d6, 0xf4d50d87, 0x455a14ed, 0xa9e3e905, 0xfcefa3f8, 0x676f02d9, 0x8d2a4c8a,
    0xfffa3942, 0x8771f681, 0x6d9d6122, 0xfde5380c, 0xa4beea44, 0x4bdecfa9, 0xf6bb4b60, 0xbebfbc70,
    0x289b7ec6, 0xeaa127fa, 0xd4ef3085, 0x04881d05, 0xd9d4d039, 0xe6db99e5, 0x1fa27cf8, 0xc4ac5665,
    0xf4292244, 0x432aff97, 0xab9423a7, 0xfc93a039, 0x655b59c3, 0x8f0ccc92, 0xffeff47d, 0x85845dd1,
    0x6fa87e4f, 0xfe2ce6e0, 0xa3014314, 0x4e0811a1, 0xf7537e82, 0xbd3af235, 0x2ad7d2bb, 0xeb86d391,
  ];

  function md5Utf8(str) {
    const bytes = utf8Bytes(str);
    const origBitLen = bytes.length * 8;
    bytes.push(0x80);
    while (bytes.length % 64 !== 56) bytes.push(0);
    const lo = origBitLen >>> 0;
    const hi = Math.floor(origBitLen / 4294967296) >>> 0;
    bytes.push(
      lo & 0xff, (lo >>> 8) & 0xff, (lo >>> 16) & 0xff, (lo >>> 24) & 0xff,
      hi & 0xff, (hi >>> 8) & 0xff, (hi >>> 16) & 0xff, (hi >>> 24) & 0xff
    );

    let a0 = 0x67452301;
    let b0 = 0xefcdab89;
    let c0 = 0x98badcfe;
    let d0 = 0x10325476;
    const m = new Array(16);

    for (let offset = 0; offset < bytes.length; offset += 64) {
      for (let j = 0; j < 16; j++) {
        const idx = offset + j * 4;
        m[j] =
          bytes[idx] |
          (bytes[idx + 1] << 8) |
          (bytes[idx + 2] << 16) |
          (bytes[idx + 3] << 24);
      }
      let a = a0;
      let b = b0;
      let c = c0;
      let d = d0;
      for (let i = 0; i < 64; i++) {
        let f, g;
        if (i < 16) {
          f = (b & c) | (~b & d);
          g = i;
        } else if (i < 32) {
          f = (d & b) | (~d & c);
          g = (5 * i + 1) % 16;
        } else if (i < 48) {
          f = b ^ c ^ d;
          g = (3 * i + 5) % 16;
        } else {
          f = c ^ (b | ~d);
          g = (7 * i) % 16;
        }
        const sum = (a + f + MD5_K[i] + m[g]) | 0;
        const rot = (sum << MD5_S[i]) | (sum >>> (32 - MD5_S[i]));
        a = d;
        d = c;
        c = b;
        b = (b + rot) | 0;
      }
      a0 = (a0 + a) | 0;
      b0 = (b0 + b) | 0;
      c0 = (c0 + c) | 0;
      d0 = (d0 + d) | 0;
    }

    function toHexLE(n) {
      let s = "";
      for (let i = 0; i < 4; i++) {
        const v = (n >>> (i * 8)) & 0xff;
        s += (v < 16 ? "0" : "") + v.toString(16);
      }
      return s;
    }
    return toHexLE(a0) + toHexLE(b0) + toHexLE(c0) + toHexLE(d0);
  }

  function getOptsSignature(cfgCode, opts) {
    if (cfgCode === "tabbarConfig_45") {
      return (
        "t:" +
        (opts.removeTabMall ? "1" : "0") +
        (opts.removeTabService ? "1" : "0") +
        (opts.removeTabMember ? "1" : "0")
      );
    }
    if (cfgCode === "HomeConfig_45") {
      return (
        "h:" +
        (opts.removeHomeNewGuest ? "1" : "0") +
        (opts.removeHomeQuickEntry ? "1" : "0") +
        (opts.removeHomeMember ? "1" : "0") +
        (opts.removeHomeActivity ? "1" : "0") +
        (opts.removeHomeBrand ? "1" : "0") +
        (opts.removeHomeAbout ? "1" : "0")
      );
    }
    if (cfgCode === "PersonalConfig") {
      return "p:" + (opts.removeMeTools ? "1" : "0");
    }
    if (cfgCode === "memberCenterMarketingConfig") {
      return "m:1";
    }
    return "";
  }

  function makeNextVersion(prevVer) {
    const tail = String(Date.now()).slice(-11);
    const padTail = ("00000000000" + tail).slice(-11);
    let num = Number("209" + padTail);
    if (typeof prevVer === "string" && prevVer.length >= 17 && prevVer.indexOf("PRD") === 0) {
      const prevNum = Number(prevVer.slice(3, 17));
      if (!isNaN(prevNum) && num <= prevNum) {
        num = prevNum + 1;
      }
    }
    return "PRD" + String(num);
  }

  function appendQueryParam(url, key, val) {
    const sep = url.indexOf("?") === -1 ? "?" : "&";
    return url + sep + encodeURIComponent(key) + "=" + encodeURIComponent(val);
  }

  function extractQueryParam(url, key) {
    const qIdx = url.indexOf("?");
    if (qIdx === -1) return "";
    const query = url.slice(qIdx + 1);
    const pairs = query.split("&");
    for (let i = 0; i < pairs.length; i++) {
      const eq = pairs[i].indexOf("=");
      if (eq <= 0) continue;
      if (decodeURIComponent(pairs[i].slice(0, eq)) === key) {
        return decodeURIComponent(pairs[i].slice(eq + 1));
      }
    }
    return "";
  }

  function detectCfgCodeFromUrl(url) {
    if (url.indexOf("/frontconf/tabbarconfig_45/") !== -1) return "tabbarConfig_45";
    if (url.indexOf("/frontconf/homeconfig_45/") !== -1) return "HomeConfig_45";
    if (url.indexOf("/frontconf/personalconfig/") !== -1) return "PersonalConfig";
    if (url.indexOf("/frontconf/membercentermarketingconfig/") !== -1) return "memberCenterMarketingConfig";
    return "";
  }

  function readRawStore(key) {
    try {
      if (typeof $persistentStore !== "undefined" && $persistentStore && $persistentStore.read) {
        return $persistentStore.read(key) || null;
      }
    } catch (e) {}
    return null;
  }

  function writeRawStore(key, str) {
    try {
      if (typeof $persistentStore !== "undefined" && $persistentStore && $persistentStore.write) {
        $persistentStore.write(String(str), key);
      }
    } catch (e) {}
  }

  function readStore(key) {
    const raw = readRawStore(key);
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch (e) {
      return null;
    }
  }

  function writeStore(key, val) {
    try {
      writeRawStore(key, JSON.stringify(val));
    } catch (e) {}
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
    if (!obj.content || typeof obj.content !== "object") return false;
    let modified = false;

    if (Array.isArray(obj.content.components)) {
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
    }

    if (opts.removeHomeAbout && Array.isArray(obj.content.commonData)) {
      for (let i = 0; i < obj.content.commonData.length; i++) {
        const cd = obj.content.commonData[i];
        if (
          cd &&
          cd.attributes &&
          Array.isArray(cd.attributes.understandList) &&
          cd.attributes.understandList.length > 0
        ) {
          cd.attributes.understandList = [];
          modified = true;
        }
      }
    }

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

  function transformStaticConfig(cfgCode, obj, opts, forcedVer) {
    let modified = false;
    if (forcedVer && obj.cfgVersion !== forcedVer) {
      obj.cfgVersion = forcedVer;
      modified = true;
    }
    if (cfgCode === "tabbarConfig_45") {
      if (handleTabbarConfig(obj, opts)) modified = true;
    } else if (cfgCode === "HomeConfig_45") {
      if (handleHomeConfig(obj, opts)) modified = true;
    } else if (cfgCode === "PersonalConfig") {
      if (handlePersonalConfig(obj, opts)) modified = true;
    } else if (cfgCode === "memberCenterMarketingConfig") {
      if (handleMemberMarketingConfig(obj)) modified = true;
    }
    return modified;
  }

  function isCacheFresh(cached, optsSig) {
    if (
      !cached ||
      cached.optsSig !== optsSig ||
      !cached.newVer ||
      !cached.newMd5 ||
      !cached.origUrl
    ) {
      return false;
    }
    if (typeof cached.ts === "number" && Date.now() - cached.ts > CACHE_TTL_MS) {
      return false;
    }
    return true;
  }

  function handleRequest() {
    if (typeof $request === "undefined" || !$request) {
      $done({});
      return;
    }
    const url = $request.url || "";

    if (url.indexOf("/frontconf/") !== -1) {
      const cfgCode = detectCfgCodeFromUrl(url);
      const hzver = extractQueryParam(url, "_hzver");
      if (cfgCode && hzver) {
        const cached = readStore(CFG_STORE_PREFIX + cfgCode);
        if (cached && cached.newVer === hzver && cached.newMd5) {
          const cachedBody = readRawStore(BODY_STORE_PREFIX + cfgCode);
          if (cachedBody && md5Utf8(cachedBody) === cached.newMd5) {
            $done({
              response: {
                status: 200,
                headers: {
                  "Content-Type": "application/json;charset=UTF-8",
                  "Cache-Control": "no-store",
                },
                body: cachedBody,
              },
            });
            return;
          }
        }
      }

      const headers = Object.assign({}, $request.headers || {});
      let changed = false;
      for (const k in headers) {
        const lk = k.toLowerCase();
        if (lk === "if-none-match" || lk === "if-modified-since") {
          delete headers[k];
          changed = true;
        }
      }
      if (changed) {
        $done({ headers: headers });
      } else {
        $done({});
      }
      return;
    }

    if (url.indexOf("/config/getStaticConfig") !== -1 && typeof $request.body === "string") {
      let bodyObj;
      try {
        bodyObj = JSON.parse($request.body);
      } catch (e) {
        $done({});
        return;
      }
      if (bodyObj && FORCE_REFRESH_CFGS[bodyObj.cfgCode]) {
        const cfgCode = bodyObj.cfgCode;
        const opts = parseOptions();
        const optsSig = getOptsSignature(cfgCode, opts);
        const cached = readStore(CFG_STORE_PREFIX + cfgCode);

        if (isCacheFresh(cached, optsSig)) {
          if (bodyObj.cfgVersion === cached.newVer) {
            $done({
              response: {
                status: 200,
                headers: { "Content-Type": "application/json;charset=UTF-8" },
                body: JSON.stringify({
                  ResultType: 0,
                  obj: { isSame: true },
                }),
              },
            });
            return;
          }
          $done({
            response: {
              status: 200,
              headers: { "Content-Type": "application/json;charset=UTF-8" },
              body: JSON.stringify({
                ResultType: 0,
                obj: {
                  alloIncrement: false,
                  cfgCode: cfgCode,
                  cfgVersion: cached.newVer,
                  isSame: false,
                  md5: cached.newMd5,
                  updateConent: "",
                  url: appendQueryParam(cached.origUrl, "_hzver", cached.newVer),
                },
              }),
            },
          });
          return;
        }

        if (bodyObj.cfgVersion) {
          bodyObj.cfgVersion = "";
          $done({ body: JSON.stringify(bodyObj) });
          return;
        }
      }
    }

    $done({});
  }

  function handleStaticConfigResponse(obj, opts) {
    if (!obj || obj.ResultType !== 0 || !obj.obj) {
      $done({});
      return;
    }
    const info = obj.obj;
    const cfgCode = info.cfgCode;
    if (!FORCE_REFRESH_CFGS[cfgCode] || !info.url) {
      $done({});
      return;
    }

    const origUrl = String(info.url);
    const origMd5 = String(info.md5 || "");
    const optsSig = getOptsSignature(cfgCode, opts);
    const storeKey = CFG_STORE_PREFIX + cfgCode;
    const bodyKey = BODY_STORE_PREFIX + cfgCode;
    const cached = readStore(storeKey);

    if (
      cached &&
      cached.origMd5 === origMd5 &&
      cached.optsSig === optsSig &&
      cached.newVer &&
      cached.newMd5 &&
      readRawStore(bodyKey)
    ) {
      cached.ts = Date.now();
      writeStore(storeKey, cached);
      info.cfgVersion = cached.newVer;
      info.md5 = cached.newMd5;
      info.url = appendQueryParam(origUrl, "_hzver", cached.newVer);
      info.isSame = false;
      $done({ body: JSON.stringify(obj) });
      return;
    }

    if (typeof $httpClient === "undefined" || !$httpClient || !$httpClient.get) {
      $done({});
      return;
    }

    const newVer = makeNextVersion(cached && cached.newVer);
    $httpClient.get(
      {
        url: origUrl,
        headers: {
          "Cache-Control": "no-cache",
          Pragma: "no-cache",
        },
      },
      function (err, resp, data) {
        if (err || !data || typeof data !== "string") {
          $done({});
          return;
        }
        let cfgObj;
        try {
          cfgObj = JSON.parse(data);
        } catch (e) {
          $done({});
          return;
        }
        transformStaticConfig(cfgCode, cfgObj, opts, newVer);
        const outBody = JSON.stringify(cfgObj);
        const newMd5 = md5Utf8(outBody);

        writeRawStore(bodyKey, outBody);
        writeStore(storeKey, {
          origUrl: origUrl,
          origMd5: origMd5,
          optsSig: optsSig,
          newVer: newVer,
          newMd5: newMd5,
          ts: Date.now(),
        });

        info.cfgVersion = newVer;
        info.md5 = newMd5;
        info.url = appendQueryParam(origUrl, "_hzver", newVer);
        info.isSame = false;
        $done({ body: JSON.stringify(obj) });
      }
    );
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

    if (url.indexOf("/config/getStaticConfig") !== -1) {
      handleStaticConfigResponse(obj, opts);
      return;
    }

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
      const hzver = extractQueryParam(url, "_hzver");
      modified = transformStaticConfig("tabbarConfig_45", obj, opts, hzver);
    } else if (url.indexOf("/frontconf/homeconfig_45/") !== -1) {
      const hzver = extractQueryParam(url, "_hzver");
      modified = transformStaticConfig("HomeConfig_45", obj, opts, hzver);
    } else if (url.indexOf("/frontconf/personalconfig/") !== -1) {
      const hzver = extractQueryParam(url, "_hzver");
      modified = transformStaticConfig("PersonalConfig", obj, opts, hzver);
    } else if (url.indexOf("/frontconf/membercentermarketingconfig/") !== -1) {
      const hzver = extractQueryParam(url, "_hzver");
      modified = transformStaticConfig("memberCenterMarketingConfig", obj, opts, hzver);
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
      handleRequest();
    } else {
      handleResponse();
    }
  } catch (err) {
    console.log("[HuazhuClean] Error: " + err);
    $done({});
  }
})();
