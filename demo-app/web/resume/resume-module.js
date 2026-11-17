var lf = Object.defineProperty;
var of = (e, t, n) => t in e ? lf(e, t, { enumerable: !0, configurable: !0, writable: !0, value: n }) : e[t] = n;
var La = (e, t, n) => of(e, typeof t != "symbol" ? t + "" : t, n);
function af(e, t) {
  for (var n = 0; n < t.length; n++) {
    const r = t[n];
    if (typeof r != "string" && !Array.isArray(r)) {
      for (const l in r)
        if (l !== "default" && !(l in e)) {
          const i = Object.getOwnPropertyDescriptor(r, l);
          i && Object.defineProperty(e, l, i.get ? i : {
            enumerable: !0,
            get: () => r[l]
          });
        }
    }
  }
  return Object.freeze(Object.defineProperty(e, Symbol.toStringTag, { value: "Module" }));
}
function su(e) {
  return e && e.__esModule && Object.prototype.hasOwnProperty.call(e, "default") ? e.default : e;
}
var uu = { exports: {} }, zl = {}, cu = { exports: {} }, M = {};
/**
 * @license React
 * react.production.min.js
 *
 * Copyright (c) Facebook, Inc. and its affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */
var xr = Symbol.for("react.element"), sf = Symbol.for("react.portal"), uf = Symbol.for("react.fragment"), cf = Symbol.for("react.strict_mode"), df = Symbol.for("react.profiler"), ff = Symbol.for("react.provider"), pf = Symbol.for("react.context"), mf = Symbol.for("react.forward_ref"), hf = Symbol.for("react.suspense"), gf = Symbol.for("react.memo"), vf = Symbol.for("react.lazy"), Ta = Symbol.iterator;
function yf(e) {
  return e === null || typeof e != "object" ? null : (e = Ta && e[Ta] || e["@@iterator"], typeof e == "function" ? e : null);
}
var du = { isMounted: function() {
  return !1;
}, enqueueForceUpdate: function() {
}, enqueueReplaceState: function() {
}, enqueueSetState: function() {
} }, fu = Object.assign, pu = {};
function Nn(e, t, n) {
  this.props = e, this.context = t, this.refs = pu, this.updater = n || du;
}
Nn.prototype.isReactComponent = {};
Nn.prototype.setState = function(e, t) {
  if (typeof e != "object" && typeof e != "function" && e != null) throw Error("setState(...): takes an object of state variables to update or a function which returns an object of state variables.");
  this.updater.enqueueSetState(this, e, t, "setState");
};
Nn.prototype.forceUpdate = function(e) {
  this.updater.enqueueForceUpdate(this, e, "forceUpdate");
};
function mu() {
}
mu.prototype = Nn.prototype;
function Eo(e, t, n) {
  this.props = e, this.context = t, this.refs = pu, this.updater = n || du;
}
var Co = Eo.prototype = new mu();
Co.constructor = Eo;
fu(Co, Nn.prototype);
Co.isPureReactComponent = !0;
var Ra = Array.isArray, hu = Object.prototype.hasOwnProperty, _o = { current: null }, gu = { key: !0, ref: !0, __self: !0, __source: !0 };
function vu(e, t, n) {
  var r, l = {}, i = null, o = null;
  if (t != null) for (r in t.ref !== void 0 && (o = t.ref), t.key !== void 0 && (i = "" + t.key), t) hu.call(t, r) && !gu.hasOwnProperty(r) && (l[r] = t[r]);
  var u = arguments.length - 2;
  if (u === 1) l.children = n;
  else if (1 < u) {
    for (var s = Array(u), c = 0; c < u; c++) s[c] = arguments[c + 2];
    l.children = s;
  }
  if (e && e.defaultProps) for (r in u = e.defaultProps, u) l[r] === void 0 && (l[r] = u[r]);
  return { $$typeof: xr, type: e, key: i, ref: o, props: l, _owner: _o.current };
}
function xf(e, t) {
  return { $$typeof: xr, type: e.type, key: t, ref: e.ref, props: e.props, _owner: e._owner };
}
function zo(e) {
  return typeof e == "object" && e !== null && e.$$typeof === xr;
}
function wf(e) {
  var t = { "=": "=0", ":": "=2" };
  return "$" + e.replace(/[=:]/g, function(n) {
    return t[n];
  });
}
var Ma = /\/+/g;
function Xl(e, t) {
  return typeof e == "object" && e !== null && e.key != null ? wf("" + e.key) : t.toString(36);
}
function Qr(e, t, n, r, l) {
  var i = typeof e;
  (i === "undefined" || i === "boolean") && (e = null);
  var o = !1;
  if (e === null) o = !0;
  else switch (i) {
    case "string":
    case "number":
      o = !0;
      break;
    case "object":
      switch (e.$$typeof) {
        case xr:
        case sf:
          o = !0;
      }
  }
  if (o) return o = e, l = l(o), e = r === "" ? "." + Xl(o, 0) : r, Ra(l) ? (n = "", e != null && (n = e.replace(Ma, "$&/") + "/"), Qr(l, t, n, "", function(c) {
    return c;
  })) : l != null && (zo(l) && (l = xf(l, n + (!l.key || o && o.key === l.key ? "" : ("" + l.key).replace(Ma, "$&/") + "/") + e)), t.push(l)), 1;
  if (o = 0, r = r === "" ? "." : r + ":", Ra(e)) for (var u = 0; u < e.length; u++) {
    i = e[u];
    var s = r + Xl(i, u);
    o += Qr(i, t, n, s, l);
  }
  else if (s = yf(e), typeof s == "function") for (e = s.call(e), u = 0; !(i = e.next()).done; ) i = i.value, s = r + Xl(i, u++), o += Qr(i, t, n, s, l);
  else if (i === "object") throw t = String(e), Error("Objects are not valid as a React child (found: " + (t === "[object Object]" ? "object with keys {" + Object.keys(e).join(", ") + "}" : t) + "). If you meant to render a collection of children, use an array instead.");
  return o;
}
function _r(e, t, n) {
  if (e == null) return e;
  var r = [], l = 0;
  return Qr(e, r, "", "", function(i) {
    return t.call(n, i, l++);
  }), r;
}
function kf(e) {
  if (e._status === -1) {
    var t = e._result;
    t = t(), t.then(function(n) {
      (e._status === 0 || e._status === -1) && (e._status = 1, e._result = n);
    }, function(n) {
      (e._status === 0 || e._status === -1) && (e._status = 2, e._result = n);
    }), e._status === -1 && (e._status = 0, e._result = t);
  }
  if (e._status === 1) return e._result.default;
  throw e._result;
}
var fe = { current: null }, Kr = { transition: null }, bf = { ReactCurrentDispatcher: fe, ReactCurrentBatchConfig: Kr, ReactCurrentOwner: _o };
function yu() {
  throw Error("act(...) is not supported in production builds of React.");
}
M.Children = { map: _r, forEach: function(e, t, n) {
  _r(e, function() {
    t.apply(this, arguments);
  }, n);
}, count: function(e) {
  var t = 0;
  return _r(e, function() {
    t++;
  }), t;
}, toArray: function(e) {
  return _r(e, function(t) {
    return t;
  }) || [];
}, only: function(e) {
  if (!zo(e)) throw Error("React.Children.only expected to receive a single React element child.");
  return e;
} };
M.Component = Nn;
M.Fragment = uf;
M.Profiler = df;
M.PureComponent = Eo;
M.StrictMode = cf;
M.Suspense = hf;
M.__SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED = bf;
M.act = yu;
M.cloneElement = function(e, t, n) {
  if (e == null) throw Error("React.cloneElement(...): The argument must be a React element, but you passed " + e + ".");
  var r = fu({}, e.props), l = e.key, i = e.ref, o = e._owner;
  if (t != null) {
    if (t.ref !== void 0 && (i = t.ref, o = _o.current), t.key !== void 0 && (l = "" + t.key), e.type && e.type.defaultProps) var u = e.type.defaultProps;
    for (s in t) hu.call(t, s) && !gu.hasOwnProperty(s) && (r[s] = t[s] === void 0 && u !== void 0 ? u[s] : t[s]);
  }
  var s = arguments.length - 2;
  if (s === 1) r.children = n;
  else if (1 < s) {
    u = Array(s);
    for (var c = 0; c < s; c++) u[c] = arguments[c + 2];
    r.children = u;
  }
  return { $$typeof: xr, type: e.type, key: l, ref: i, props: r, _owner: o };
};
M.createContext = function(e) {
  return e = { $$typeof: pf, _currentValue: e, _currentValue2: e, _threadCount: 0, Provider: null, Consumer: null, _defaultValue: null, _globalName: null }, e.Provider = { $$typeof: ff, _context: e }, e.Consumer = e;
};
M.createElement = vu;
M.createFactory = function(e) {
  var t = vu.bind(null, e);
  return t.type = e, t;
};
M.createRef = function() {
  return { current: null };
};
M.forwardRef = function(e) {
  return { $$typeof: mf, render: e };
};
M.isValidElement = zo;
M.lazy = function(e) {
  return { $$typeof: vf, _payload: { _status: -1, _result: e }, _init: kf };
};
M.memo = function(e, t) {
  return { $$typeof: gf, type: e, compare: t === void 0 ? null : t };
};
M.startTransition = function(e) {
  var t = Kr.transition;
  Kr.transition = {};
  try {
    e();
  } finally {
    Kr.transition = t;
  }
};
M.unstable_act = yu;
M.useCallback = function(e, t) {
  return fe.current.useCallback(e, t);
};
M.useContext = function(e) {
  return fe.current.useContext(e);
};
M.useDebugValue = function() {
};
M.useDeferredValue = function(e) {
  return fe.current.useDeferredValue(e);
};
M.useEffect = function(e, t) {
  return fe.current.useEffect(e, t);
};
M.useId = function() {
  return fe.current.useId();
};
M.useImperativeHandle = function(e, t, n) {
  return fe.current.useImperativeHandle(e, t, n);
};
M.useInsertionEffect = function(e, t) {
  return fe.current.useInsertionEffect(e, t);
};
M.useLayoutEffect = function(e, t) {
  return fe.current.useLayoutEffect(e, t);
};
M.useMemo = function(e, t) {
  return fe.current.useMemo(e, t);
};
M.useReducer = function(e, t, n) {
  return fe.current.useReducer(e, t, n);
};
M.useRef = function(e) {
  return fe.current.useRef(e);
};
M.useState = function(e) {
  return fe.current.useState(e);
};
M.useSyncExternalStore = function(e, t, n) {
  return fe.current.useSyncExternalStore(e, t, n);
};
M.useTransition = function() {
  return fe.current.useTransition();
};
M.version = "18.3.1";
cu.exports = M;
var k = cu.exports;
const xu = /* @__PURE__ */ su(k), jf = /* @__PURE__ */ af({
  __proto__: null,
  default: xu
}, [k]);
/**
 * @license React
 * react-jsx-runtime.production.min.js
 *
 * Copyright (c) Facebook, Inc. and its affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */
var Sf = k, Nf = Symbol.for("react.element"), Ef = Symbol.for("react.fragment"), Cf = Object.prototype.hasOwnProperty, _f = Sf.__SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED.ReactCurrentOwner, zf = { key: !0, ref: !0, __self: !0, __source: !0 };
function wu(e, t, n) {
  var r, l = {}, i = null, o = null;
  n !== void 0 && (i = "" + n), t.key !== void 0 && (i = "" + t.key), t.ref !== void 0 && (o = t.ref);
  for (r in t) Cf.call(t, r) && !zf.hasOwnProperty(r) && (l[r] = t[r]);
  if (e && e.defaultProps) for (r in t = e.defaultProps, t) l[r] === void 0 && (l[r] = t[r]);
  return { $$typeof: Nf, type: e, key: i, ref: o, props: l, _owner: _f.current };
}
zl.Fragment = Ef;
zl.jsx = wu;
zl.jsxs = wu;
uu.exports = zl;
var a = uu.exports, ku = { exports: {} }, Ne = {}, bu = { exports: {} }, ju = {};
/**
 * @license React
 * scheduler.production.min.js
 *
 * Copyright (c) Facebook, Inc. and its affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */
(function(e) {
  function t(_, P) {
    var T = _.length;
    _.push(P);
    e: for (; 0 < T; ) {
      var Q = T - 1 >>> 1, Z = _[Q];
      if (0 < l(Z, P)) _[Q] = P, _[T] = Z, T = Q;
      else break e;
    }
  }
  function n(_) {
    return _.length === 0 ? null : _[0];
  }
  function r(_) {
    if (_.length === 0) return null;
    var P = _[0], T = _.pop();
    if (T !== P) {
      _[0] = T;
      e: for (var Q = 0, Z = _.length, Er = Z >>> 1; Q < Er; ) {
        var Pt = 2 * (Q + 1) - 1, Yl = _[Pt], Lt = Pt + 1, Cr = _[Lt];
        if (0 > l(Yl, T)) Lt < Z && 0 > l(Cr, Yl) ? (_[Q] = Cr, _[Lt] = T, Q = Lt) : (_[Q] = Yl, _[Pt] = T, Q = Pt);
        else if (Lt < Z && 0 > l(Cr, T)) _[Q] = Cr, _[Lt] = T, Q = Lt;
        else break e;
      }
    }
    return P;
  }
  function l(_, P) {
    var T = _.sortIndex - P.sortIndex;
    return T !== 0 ? T : _.id - P.id;
  }
  if (typeof performance == "object" && typeof performance.now == "function") {
    var i = performance;
    e.unstable_now = function() {
      return i.now();
    };
  } else {
    var o = Date, u = o.now();
    e.unstable_now = function() {
      return o.now() - u;
    };
  }
  var s = [], c = [], p = 1, d = null, m = 3, h = !1, y = !1, x = !1, N = typeof setTimeout == "function" ? setTimeout : null, g = typeof clearTimeout == "function" ? clearTimeout : null, f = typeof setImmediate < "u" ? setImmediate : null;
  typeof navigator < "u" && navigator.scheduling !== void 0 && navigator.scheduling.isInputPending !== void 0 && navigator.scheduling.isInputPending.bind(navigator.scheduling);
  function v(_) {
    for (var P = n(c); P !== null; ) {
      if (P.callback === null) r(c);
      else if (P.startTime <= _) r(c), P.sortIndex = P.expirationTime, t(s, P);
      else break;
      P = n(c);
    }
  }
  function w(_) {
    if (x = !1, v(_), !y) if (n(s) !== null) y = !0, Ql(j);
    else {
      var P = n(c);
      P !== null && Kl(w, P.startTime - _);
    }
  }
  function j(_, P) {
    y = !1, x && (x = !1, g(z), z = -1), h = !0;
    var T = m;
    try {
      for (v(P), d = n(s); d !== null && (!(d.expirationTime > P) || _ && !Re()); ) {
        var Q = d.callback;
        if (typeof Q == "function") {
          d.callback = null, m = d.priorityLevel;
          var Z = Q(d.expirationTime <= P);
          P = e.unstable_now(), typeof Z == "function" ? d.callback = Z : d === n(s) && r(s), v(P);
        } else r(s);
        d = n(s);
      }
      if (d !== null) var Er = !0;
      else {
        var Pt = n(c);
        Pt !== null && Kl(w, Pt.startTime - P), Er = !1;
      }
      return Er;
    } finally {
      d = null, m = T, h = !1;
    }
  }
  var S = !1, C = null, z = -1, L = 5, R = -1;
  function Re() {
    return !(e.unstable_now() - R < L);
  }
  function Pn() {
    if (C !== null) {
      var _ = e.unstable_now();
      R = _;
      var P = !0;
      try {
        P = C(!0, _);
      } finally {
        P ? Ln() : (S = !1, C = null);
      }
    } else S = !1;
  }
  var Ln;
  if (typeof f == "function") Ln = function() {
    f(Pn);
  };
  else if (typeof MessageChannel < "u") {
    var Pa = new MessageChannel(), rf = Pa.port2;
    Pa.port1.onmessage = Pn, Ln = function() {
      rf.postMessage(null);
    };
  } else Ln = function() {
    N(Pn, 0);
  };
  function Ql(_) {
    C = _, S || (S = !0, Ln());
  }
  function Kl(_, P) {
    z = N(function() {
      _(e.unstable_now());
    }, P);
  }
  e.unstable_IdlePriority = 5, e.unstable_ImmediatePriority = 1, e.unstable_LowPriority = 4, e.unstable_NormalPriority = 3, e.unstable_Profiling = null, e.unstable_UserBlockingPriority = 2, e.unstable_cancelCallback = function(_) {
    _.callback = null;
  }, e.unstable_continueExecution = function() {
    y || h || (y = !0, Ql(j));
  }, e.unstable_forceFrameRate = function(_) {
    0 > _ || 125 < _ ? console.error("forceFrameRate takes a positive int between 0 and 125, forcing frame rates higher than 125 fps is not supported") : L = 0 < _ ? Math.floor(1e3 / _) : 5;
  }, e.unstable_getCurrentPriorityLevel = function() {
    return m;
  }, e.unstable_getFirstCallbackNode = function() {
    return n(s);
  }, e.unstable_next = function(_) {
    switch (m) {
      case 1:
      case 2:
      case 3:
        var P = 3;
        break;
      default:
        P = m;
    }
    var T = m;
    m = P;
    try {
      return _();
    } finally {
      m = T;
    }
  }, e.unstable_pauseExecution = function() {
  }, e.unstable_requestPaint = function() {
  }, e.unstable_runWithPriority = function(_, P) {
    switch (_) {
      case 1:
      case 2:
      case 3:
      case 4:
      case 5:
        break;
      default:
        _ = 3;
    }
    var T = m;
    m = _;
    try {
      return P();
    } finally {
      m = T;
    }
  }, e.unstable_scheduleCallback = function(_, P, T) {
    var Q = e.unstable_now();
    switch (typeof T == "object" && T !== null ? (T = T.delay, T = typeof T == "number" && 0 < T ? Q + T : Q) : T = Q, _) {
      case 1:
        var Z = -1;
        break;
      case 2:
        Z = 250;
        break;
      case 5:
        Z = 1073741823;
        break;
      case 4:
        Z = 1e4;
        break;
      default:
        Z = 5e3;
    }
    return Z = T + Z, _ = { id: p++, callback: P, priorityLevel: _, startTime: T, expirationTime: Z, sortIndex: -1 }, T > Q ? (_.sortIndex = T, t(c, _), n(s) === null && _ === n(c) && (x ? (g(z), z = -1) : x = !0, Kl(w, T - Q))) : (_.sortIndex = Z, t(s, _), y || h || (y = !0, Ql(j))), _;
  }, e.unstable_shouldYield = Re, e.unstable_wrapCallback = function(_) {
    var P = m;
    return function() {
      var T = m;
      m = P;
      try {
        return _.apply(this, arguments);
      } finally {
        m = T;
      }
    };
  };
})(ju);
bu.exports = ju;
var Pf = bu.exports;
/**
 * @license React
 * react-dom.production.min.js
 *
 * Copyright (c) Facebook, Inc. and its affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */
var Lf = k, Se = Pf;
function b(e) {
  for (var t = "https://reactjs.org/docs/error-decoder.html?invariant=" + e, n = 1; n < arguments.length; n++) t += "&args[]=" + encodeURIComponent(arguments[n]);
  return "Minified React error #" + e + "; visit " + t + " for the full message or use the non-minified dev environment for full errors and additional helpful warnings.";
}
var Su = /* @__PURE__ */ new Set(), tr = {};
function Yt(e, t) {
  vn(e, t), vn(e + "Capture", t);
}
function vn(e, t) {
  for (tr[e] = t, e = 0; e < t.length; e++) Su.add(t[e]);
}
var et = !(typeof window > "u" || typeof window.document > "u" || typeof window.document.createElement > "u"), zi = Object.prototype.hasOwnProperty, Tf = /^[:A-Z_a-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u02FF\u0370-\u037D\u037F-\u1FFF\u200C-\u200D\u2070-\u218F\u2C00-\u2FEF\u3001-\uD7FF\uF900-\uFDCF\uFDF0-\uFFFD][:A-Z_a-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u02FF\u0370-\u037D\u037F-\u1FFF\u200C-\u200D\u2070-\u218F\u2C00-\u2FEF\u3001-\uD7FF\uF900-\uFDCF\uFDF0-\uFFFD\-.0-9\u00B7\u0300-\u036F\u203F-\u2040]*$/, Oa = {}, Da = {};
function Rf(e) {
  return zi.call(Da, e) ? !0 : zi.call(Oa, e) ? !1 : Tf.test(e) ? Da[e] = !0 : (Oa[e] = !0, !1);
}
function Mf(e, t, n, r) {
  if (n !== null && n.type === 0) return !1;
  switch (typeof t) {
    case "function":
    case "symbol":
      return !0;
    case "boolean":
      return r ? !1 : n !== null ? !n.acceptsBooleans : (e = e.toLowerCase().slice(0, 5), e !== "data-" && e !== "aria-");
    default:
      return !1;
  }
}
function Of(e, t, n, r) {
  if (t === null || typeof t > "u" || Mf(e, t, n, r)) return !0;
  if (r) return !1;
  if (n !== null) switch (n.type) {
    case 3:
      return !t;
    case 4:
      return t === !1;
    case 5:
      return isNaN(t);
    case 6:
      return isNaN(t) || 1 > t;
  }
  return !1;
}
function pe(e, t, n, r, l, i, o) {
  this.acceptsBooleans = t === 2 || t === 3 || t === 4, this.attributeName = r, this.attributeNamespace = l, this.mustUseProperty = n, this.propertyName = e, this.type = t, this.sanitizeURL = i, this.removeEmptyString = o;
}
var le = {};
"children dangerouslySetInnerHTML defaultValue defaultChecked innerHTML suppressContentEditableWarning suppressHydrationWarning style".split(" ").forEach(function(e) {
  le[e] = new pe(e, 0, !1, e, null, !1, !1);
});
[["acceptCharset", "accept-charset"], ["className", "class"], ["htmlFor", "for"], ["httpEquiv", "http-equiv"]].forEach(function(e) {
  var t = e[0];
  le[t] = new pe(t, 1, !1, e[1], null, !1, !1);
});
["contentEditable", "draggable", "spellCheck", "value"].forEach(function(e) {
  le[e] = new pe(e, 2, !1, e.toLowerCase(), null, !1, !1);
});
["autoReverse", "externalResourcesRequired", "focusable", "preserveAlpha"].forEach(function(e) {
  le[e] = new pe(e, 2, !1, e, null, !1, !1);
});
"allowFullScreen async autoFocus autoPlay controls default defer disabled disablePictureInPicture disableRemotePlayback formNoValidate hidden loop noModule noValidate open playsInline readOnly required reversed scoped seamless itemScope".split(" ").forEach(function(e) {
  le[e] = new pe(e, 3, !1, e.toLowerCase(), null, !1, !1);
});
["checked", "multiple", "muted", "selected"].forEach(function(e) {
  le[e] = new pe(e, 3, !0, e, null, !1, !1);
});
["capture", "download"].forEach(function(e) {
  le[e] = new pe(e, 4, !1, e, null, !1, !1);
});
["cols", "rows", "size", "span"].forEach(function(e) {
  le[e] = new pe(e, 6, !1, e, null, !1, !1);
});
["rowSpan", "start"].forEach(function(e) {
  le[e] = new pe(e, 5, !1, e.toLowerCase(), null, !1, !1);
});
var Po = /[\-:]([a-z])/g;
function Lo(e) {
  return e[1].toUpperCase();
}
"accent-height alignment-baseline arabic-form baseline-shift cap-height clip-path clip-rule color-interpolation color-interpolation-filters color-profile color-rendering dominant-baseline enable-background fill-opacity fill-rule flood-color flood-opacity font-family font-size font-size-adjust font-stretch font-style font-variant font-weight glyph-name glyph-orientation-horizontal glyph-orientation-vertical horiz-adv-x horiz-origin-x image-rendering letter-spacing lighting-color marker-end marker-mid marker-start overline-position overline-thickness paint-order panose-1 pointer-events rendering-intent shape-rendering stop-color stop-opacity strikethrough-position strikethrough-thickness stroke-dasharray stroke-dashoffset stroke-linecap stroke-linejoin stroke-miterlimit stroke-opacity stroke-width text-anchor text-decoration text-rendering underline-position underline-thickness unicode-bidi unicode-range units-per-em v-alphabetic v-hanging v-ideographic v-mathematical vector-effect vert-adv-y vert-origin-x vert-origin-y word-spacing writing-mode xmlns:xlink x-height".split(" ").forEach(function(e) {
  var t = e.replace(
    Po,
    Lo
  );
  le[t] = new pe(t, 1, !1, e, null, !1, !1);
});
"xlink:actuate xlink:arcrole xlink:role xlink:show xlink:title xlink:type".split(" ").forEach(function(e) {
  var t = e.replace(Po, Lo);
  le[t] = new pe(t, 1, !1, e, "http://www.w3.org/1999/xlink", !1, !1);
});
["xml:base", "xml:lang", "xml:space"].forEach(function(e) {
  var t = e.replace(Po, Lo);
  le[t] = new pe(t, 1, !1, e, "http://www.w3.org/XML/1998/namespace", !1, !1);
});
["tabIndex", "crossOrigin"].forEach(function(e) {
  le[e] = new pe(e, 1, !1, e.toLowerCase(), null, !1, !1);
});
le.xlinkHref = new pe("xlinkHref", 1, !1, "xlink:href", "http://www.w3.org/1999/xlink", !0, !1);
["src", "href", "action", "formAction"].forEach(function(e) {
  le[e] = new pe(e, 1, !1, e.toLowerCase(), null, !0, !0);
});
function To(e, t, n, r) {
  var l = le.hasOwnProperty(t) ? le[t] : null;
  (l !== null ? l.type !== 0 : r || !(2 < t.length) || t[0] !== "o" && t[0] !== "O" || t[1] !== "n" && t[1] !== "N") && (Of(t, n, l, r) && (n = null), r || l === null ? Rf(t) && (n === null ? e.removeAttribute(t) : e.setAttribute(t, "" + n)) : l.mustUseProperty ? e[l.propertyName] = n === null ? l.type === 3 ? !1 : "" : n : (t = l.attributeName, r = l.attributeNamespace, n === null ? e.removeAttribute(t) : (l = l.type, n = l === 3 || l === 4 && n === !0 ? "" : "" + n, r ? e.setAttributeNS(r, t, n) : e.setAttribute(t, n))));
}
var lt = Lf.__SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED, zr = Symbol.for("react.element"), qt = Symbol.for("react.portal"), Zt = Symbol.for("react.fragment"), Ro = Symbol.for("react.strict_mode"), Pi = Symbol.for("react.profiler"), Nu = Symbol.for("react.provider"), Eu = Symbol.for("react.context"), Mo = Symbol.for("react.forward_ref"), Li = Symbol.for("react.suspense"), Ti = Symbol.for("react.suspense_list"), Oo = Symbol.for("react.memo"), at = Symbol.for("react.lazy"), Cu = Symbol.for("react.offscreen"), Ia = Symbol.iterator;
function Tn(e) {
  return e === null || typeof e != "object" ? null : (e = Ia && e[Ia] || e["@@iterator"], typeof e == "function" ? e : null);
}
var W = Object.assign, Jl;
function Un(e) {
  if (Jl === void 0) try {
    throw Error();
  } catch (n) {
    var t = n.stack.trim().match(/\n( *(at )?)/);
    Jl = t && t[1] || "";
  }
  return `
` + Jl + e;
}
var Gl = !1;
function ql(e, t) {
  if (!e || Gl) return "";
  Gl = !0;
  var n = Error.prepareStackTrace;
  Error.prepareStackTrace = void 0;
  try {
    if (t) if (t = function() {
      throw Error();
    }, Object.defineProperty(t.prototype, "props", { set: function() {
      throw Error();
    } }), typeof Reflect == "object" && Reflect.construct) {
      try {
        Reflect.construct(t, []);
      } catch (c) {
        var r = c;
      }
      Reflect.construct(e, [], t);
    } else {
      try {
        t.call();
      } catch (c) {
        r = c;
      }
      e.call(t.prototype);
    }
    else {
      try {
        throw Error();
      } catch (c) {
        r = c;
      }
      e();
    }
  } catch (c) {
    if (c && r && typeof c.stack == "string") {
      for (var l = c.stack.split(`
`), i = r.stack.split(`
`), o = l.length - 1, u = i.length - 1; 1 <= o && 0 <= u && l[o] !== i[u]; ) u--;
      for (; 1 <= o && 0 <= u; o--, u--) if (l[o] !== i[u]) {
        if (o !== 1 || u !== 1)
          do
            if (o--, u--, 0 > u || l[o] !== i[u]) {
              var s = `
` + l[o].replace(" at new ", " at ");
              return e.displayName && s.includes("<anonymous>") && (s = s.replace("<anonymous>", e.displayName)), s;
            }
          while (1 <= o && 0 <= u);
        break;
      }
    }
  } finally {
    Gl = !1, Error.prepareStackTrace = n;
  }
  return (e = e ? e.displayName || e.name : "") ? Un(e) : "";
}
function Df(e) {
  switch (e.tag) {
    case 5:
      return Un(e.type);
    case 16:
      return Un("Lazy");
    case 13:
      return Un("Suspense");
    case 19:
      return Un("SuspenseList");
    case 0:
    case 2:
    case 15:
      return e = ql(e.type, !1), e;
    case 11:
      return e = ql(e.type.render, !1), e;
    case 1:
      return e = ql(e.type, !0), e;
    default:
      return "";
  }
}
function Ri(e) {
  if (e == null) return null;
  if (typeof e == "function") return e.displayName || e.name || null;
  if (typeof e == "string") return e;
  switch (e) {
    case Zt:
      return "Fragment";
    case qt:
      return "Portal";
    case Pi:
      return "Profiler";
    case Ro:
      return "StrictMode";
    case Li:
      return "Suspense";
    case Ti:
      return "SuspenseList";
  }
  if (typeof e == "object") switch (e.$$typeof) {
    case Eu:
      return (e.displayName || "Context") + ".Consumer";
    case Nu:
      return (e._context.displayName || "Context") + ".Provider";
    case Mo:
      var t = e.render;
      return e = e.displayName, e || (e = t.displayName || t.name || "", e = e !== "" ? "ForwardRef(" + e + ")" : "ForwardRef"), e;
    case Oo:
      return t = e.displayName || null, t !== null ? t : Ri(e.type) || "Memo";
    case at:
      t = e._payload, e = e._init;
      try {
        return Ri(e(t));
      } catch {
      }
  }
  return null;
}
function If(e) {
  var t = e.type;
  switch (e.tag) {
    case 24:
      return "Cache";
    case 9:
      return (t.displayName || "Context") + ".Consumer";
    case 10:
      return (t._context.displayName || "Context") + ".Provider";
    case 18:
      return "DehydratedFragment";
    case 11:
      return e = t.render, e = e.displayName || e.name || "", t.displayName || (e !== "" ? "ForwardRef(" + e + ")" : "ForwardRef");
    case 7:
      return "Fragment";
    case 5:
      return t;
    case 4:
      return "Portal";
    case 3:
      return "Root";
    case 6:
      return "Text";
    case 16:
      return Ri(t);
    case 8:
      return t === Ro ? "StrictMode" : "Mode";
    case 22:
      return "Offscreen";
    case 12:
      return "Profiler";
    case 21:
      return "Scope";
    case 13:
      return "Suspense";
    case 19:
      return "SuspenseList";
    case 25:
      return "TracingMarker";
    case 1:
    case 0:
    case 17:
    case 2:
    case 14:
    case 15:
      if (typeof t == "function") return t.displayName || t.name || null;
      if (typeof t == "string") return t;
  }
  return null;
}
function St(e) {
  switch (typeof e) {
    case "boolean":
    case "number":
    case "string":
    case "undefined":
      return e;
    case "object":
      return e;
    default:
      return "";
  }
}
function _u(e) {
  var t = e.type;
  return (e = e.nodeName) && e.toLowerCase() === "input" && (t === "checkbox" || t === "radio");
}
function Ff(e) {
  var t = _u(e) ? "checked" : "value", n = Object.getOwnPropertyDescriptor(e.constructor.prototype, t), r = "" + e[t];
  if (!e.hasOwnProperty(t) && typeof n < "u" && typeof n.get == "function" && typeof n.set == "function") {
    var l = n.get, i = n.set;
    return Object.defineProperty(e, t, { configurable: !0, get: function() {
      return l.call(this);
    }, set: function(o) {
      r = "" + o, i.call(this, o);
    } }), Object.defineProperty(e, t, { enumerable: n.enumerable }), { getValue: function() {
      return r;
    }, setValue: function(o) {
      r = "" + o;
    }, stopTracking: function() {
      e._valueTracker = null, delete e[t];
    } };
  }
}
function Pr(e) {
  e._valueTracker || (e._valueTracker = Ff(e));
}
function zu(e) {
  if (!e) return !1;
  var t = e._valueTracker;
  if (!t) return !0;
  var n = t.getValue(), r = "";
  return e && (r = _u(e) ? e.checked ? "true" : "false" : e.value), e = r, e !== n ? (t.setValue(e), !0) : !1;
}
function ll(e) {
  if (e = e || (typeof document < "u" ? document : void 0), typeof e > "u") return null;
  try {
    return e.activeElement || e.body;
  } catch {
    return e.body;
  }
}
function Mi(e, t) {
  var n = t.checked;
  return W({}, t, { defaultChecked: void 0, defaultValue: void 0, value: void 0, checked: n ?? e._wrapperState.initialChecked });
}
function Fa(e, t) {
  var n = t.defaultValue == null ? "" : t.defaultValue, r = t.checked != null ? t.checked : t.defaultChecked;
  n = St(t.value != null ? t.value : n), e._wrapperState = { initialChecked: r, initialValue: n, controlled: t.type === "checkbox" || t.type === "radio" ? t.checked != null : t.value != null };
}
function Pu(e, t) {
  t = t.checked, t != null && To(e, "checked", t, !1);
}
function Oi(e, t) {
  Pu(e, t);
  var n = St(t.value), r = t.type;
  if (n != null) r === "number" ? (n === 0 && e.value === "" || e.value != n) && (e.value = "" + n) : e.value !== "" + n && (e.value = "" + n);
  else if (r === "submit" || r === "reset") {
    e.removeAttribute("value");
    return;
  }
  t.hasOwnProperty("value") ? Di(e, t.type, n) : t.hasOwnProperty("defaultValue") && Di(e, t.type, St(t.defaultValue)), t.checked == null && t.defaultChecked != null && (e.defaultChecked = !!t.defaultChecked);
}
function $a(e, t, n) {
  if (t.hasOwnProperty("value") || t.hasOwnProperty("defaultValue")) {
    var r = t.type;
    if (!(r !== "submit" && r !== "reset" || t.value !== void 0 && t.value !== null)) return;
    t = "" + e._wrapperState.initialValue, n || t === e.value || (e.value = t), e.defaultValue = t;
  }
  n = e.name, n !== "" && (e.name = ""), e.defaultChecked = !!e._wrapperState.initialChecked, n !== "" && (e.name = n);
}
function Di(e, t, n) {
  (t !== "number" || ll(e.ownerDocument) !== e) && (n == null ? e.defaultValue = "" + e._wrapperState.initialValue : e.defaultValue !== "" + n && (e.defaultValue = "" + n));
}
var An = Array.isArray;
function dn(e, t, n, r) {
  if (e = e.options, t) {
    t = {};
    for (var l = 0; l < n.length; l++) t["$" + n[l]] = !0;
    for (n = 0; n < e.length; n++) l = t.hasOwnProperty("$" + e[n].value), e[n].selected !== l && (e[n].selected = l), l && r && (e[n].defaultSelected = !0);
  } else {
    for (n = "" + St(n), t = null, l = 0; l < e.length; l++) {
      if (e[l].value === n) {
        e[l].selected = !0, r && (e[l].defaultSelected = !0);
        return;
      }
      t !== null || e[l].disabled || (t = e[l]);
    }
    t !== null && (t.selected = !0);
  }
}
function Ii(e, t) {
  if (t.dangerouslySetInnerHTML != null) throw Error(b(91));
  return W({}, t, { value: void 0, defaultValue: void 0, children: "" + e._wrapperState.initialValue });
}
function Ua(e, t) {
  var n = t.value;
  if (n == null) {
    if (n = t.children, t = t.defaultValue, n != null) {
      if (t != null) throw Error(b(92));
      if (An(n)) {
        if (1 < n.length) throw Error(b(93));
        n = n[0];
      }
      t = n;
    }
    t == null && (t = ""), n = t;
  }
  e._wrapperState = { initialValue: St(n) };
}
function Lu(e, t) {
  var n = St(t.value), r = St(t.defaultValue);
  n != null && (n = "" + n, n !== e.value && (e.value = n), t.defaultValue == null && e.defaultValue !== n && (e.defaultValue = n)), r != null && (e.defaultValue = "" + r);
}
function Aa(e) {
  var t = e.textContent;
  t === e._wrapperState.initialValue && t !== "" && t !== null && (e.value = t);
}
function Tu(e) {
  switch (e) {
    case "svg":
      return "http://www.w3.org/2000/svg";
    case "math":
      return "http://www.w3.org/1998/Math/MathML";
    default:
      return "http://www.w3.org/1999/xhtml";
  }
}
function Fi(e, t) {
  return e == null || e === "http://www.w3.org/1999/xhtml" ? Tu(t) : e === "http://www.w3.org/2000/svg" && t === "foreignObject" ? "http://www.w3.org/1999/xhtml" : e;
}
var Lr, Ru = function(e) {
  return typeof MSApp < "u" && MSApp.execUnsafeLocalFunction ? function(t, n, r, l) {
    MSApp.execUnsafeLocalFunction(function() {
      return e(t, n, r, l);
    });
  } : e;
}(function(e, t) {
  if (e.namespaceURI !== "http://www.w3.org/2000/svg" || "innerHTML" in e) e.innerHTML = t;
  else {
    for (Lr = Lr || document.createElement("div"), Lr.innerHTML = "<svg>" + t.valueOf().toString() + "</svg>", t = Lr.firstChild; e.firstChild; ) e.removeChild(e.firstChild);
    for (; t.firstChild; ) e.appendChild(t.firstChild);
  }
});
function nr(e, t) {
  if (t) {
    var n = e.firstChild;
    if (n && n === e.lastChild && n.nodeType === 3) {
      n.nodeValue = t;
      return;
    }
  }
  e.textContent = t;
}
var Hn = {
  animationIterationCount: !0,
  aspectRatio: !0,
  borderImageOutset: !0,
  borderImageSlice: !0,
  borderImageWidth: !0,
  boxFlex: !0,
  boxFlexGroup: !0,
  boxOrdinalGroup: !0,
  columnCount: !0,
  columns: !0,
  flex: !0,
  flexGrow: !0,
  flexPositive: !0,
  flexShrink: !0,
  flexNegative: !0,
  flexOrder: !0,
  gridArea: !0,
  gridRow: !0,
  gridRowEnd: !0,
  gridRowSpan: !0,
  gridRowStart: !0,
  gridColumn: !0,
  gridColumnEnd: !0,
  gridColumnSpan: !0,
  gridColumnStart: !0,
  fontWeight: !0,
  lineClamp: !0,
  lineHeight: !0,
  opacity: !0,
  order: !0,
  orphans: !0,
  tabSize: !0,
  widows: !0,
  zIndex: !0,
  zoom: !0,
  fillOpacity: !0,
  floodOpacity: !0,
  stopOpacity: !0,
  strokeDasharray: !0,
  strokeDashoffset: !0,
  strokeMiterlimit: !0,
  strokeOpacity: !0,
  strokeWidth: !0
}, $f = ["Webkit", "ms", "Moz", "O"];
Object.keys(Hn).forEach(function(e) {
  $f.forEach(function(t) {
    t = t + e.charAt(0).toUpperCase() + e.substring(1), Hn[t] = Hn[e];
  });
});
function Mu(e, t, n) {
  return t == null || typeof t == "boolean" || t === "" ? "" : n || typeof t != "number" || t === 0 || Hn.hasOwnProperty(e) && Hn[e] ? ("" + t).trim() : t + "px";
}
function Ou(e, t) {
  e = e.style;
  for (var n in t) if (t.hasOwnProperty(n)) {
    var r = n.indexOf("--") === 0, l = Mu(n, t[n], r);
    n === "float" && (n = "cssFloat"), r ? e.setProperty(n, l) : e[n] = l;
  }
}
var Uf = W({ menuitem: !0 }, { area: !0, base: !0, br: !0, col: !0, embed: !0, hr: !0, img: !0, input: !0, keygen: !0, link: !0, meta: !0, param: !0, source: !0, track: !0, wbr: !0 });
function $i(e, t) {
  if (t) {
    if (Uf[e] && (t.children != null || t.dangerouslySetInnerHTML != null)) throw Error(b(137, e));
    if (t.dangerouslySetInnerHTML != null) {
      if (t.children != null) throw Error(b(60));
      if (typeof t.dangerouslySetInnerHTML != "object" || !("__html" in t.dangerouslySetInnerHTML)) throw Error(b(61));
    }
    if (t.style != null && typeof t.style != "object") throw Error(b(62));
  }
}
function Ui(e, t) {
  if (e.indexOf("-") === -1) return typeof t.is == "string";
  switch (e) {
    case "annotation-xml":
    case "color-profile":
    case "font-face":
    case "font-face-src":
    case "font-face-uri":
    case "font-face-format":
    case "font-face-name":
    case "missing-glyph":
      return !1;
    default:
      return !0;
  }
}
var Ai = null;
function Do(e) {
  return e = e.target || e.srcElement || window, e.correspondingUseElement && (e = e.correspondingUseElement), e.nodeType === 3 ? e.parentNode : e;
}
var Bi = null, fn = null, pn = null;
function Ba(e) {
  if (e = br(e)) {
    if (typeof Bi != "function") throw Error(b(280));
    var t = e.stateNode;
    t && (t = Ml(t), Bi(e.stateNode, e.type, t));
  }
}
function Du(e) {
  fn ? pn ? pn.push(e) : pn = [e] : fn = e;
}
function Iu() {
  if (fn) {
    var e = fn, t = pn;
    if (pn = fn = null, Ba(e), t) for (e = 0; e < t.length; e++) Ba(t[e]);
  }
}
function Fu(e, t) {
  return e(t);
}
function $u() {
}
var Zl = !1;
function Uu(e, t, n) {
  if (Zl) return e(t, n);
  Zl = !0;
  try {
    return Fu(e, t, n);
  } finally {
    Zl = !1, (fn !== null || pn !== null) && ($u(), Iu());
  }
}
function rr(e, t) {
  var n = e.stateNode;
  if (n === null) return null;
  var r = Ml(n);
  if (r === null) return null;
  n = r[t];
  e: switch (t) {
    case "onClick":
    case "onClickCapture":
    case "onDoubleClick":
    case "onDoubleClickCapture":
    case "onMouseDown":
    case "onMouseDownCapture":
    case "onMouseMove":
    case "onMouseMoveCapture":
    case "onMouseUp":
    case "onMouseUpCapture":
    case "onMouseEnter":
      (r = !r.disabled) || (e = e.type, r = !(e === "button" || e === "input" || e === "select" || e === "textarea")), e = !r;
      break e;
    default:
      e = !1;
  }
  if (e) return null;
  if (n && typeof n != "function") throw Error(b(231, t, typeof n));
  return n;
}
var Vi = !1;
if (et) try {
  var Rn = {};
  Object.defineProperty(Rn, "passive", { get: function() {
    Vi = !0;
  } }), window.addEventListener("test", Rn, Rn), window.removeEventListener("test", Rn, Rn);
} catch {
  Vi = !1;
}
function Af(e, t, n, r, l, i, o, u, s) {
  var c = Array.prototype.slice.call(arguments, 3);
  try {
    t.apply(n, c);
  } catch (p) {
    this.onError(p);
  }
}
var Qn = !1, il = null, ol = !1, Wi = null, Bf = { onError: function(e) {
  Qn = !0, il = e;
} };
function Vf(e, t, n, r, l, i, o, u, s) {
  Qn = !1, il = null, Af.apply(Bf, arguments);
}
function Wf(e, t, n, r, l, i, o, u, s) {
  if (Vf.apply(this, arguments), Qn) {
    if (Qn) {
      var c = il;
      Qn = !1, il = null;
    } else throw Error(b(198));
    ol || (ol = !0, Wi = c);
  }
}
function Xt(e) {
  var t = e, n = e;
  if (e.alternate) for (; t.return; ) t = t.return;
  else {
    e = t;
    do
      t = e, t.flags & 4098 && (n = t.return), e = t.return;
    while (e);
  }
  return t.tag === 3 ? n : null;
}
function Au(e) {
  if (e.tag === 13) {
    var t = e.memoizedState;
    if (t === null && (e = e.alternate, e !== null && (t = e.memoizedState)), t !== null) return t.dehydrated;
  }
  return null;
}
function Va(e) {
  if (Xt(e) !== e) throw Error(b(188));
}
function Hf(e) {
  var t = e.alternate;
  if (!t) {
    if (t = Xt(e), t === null) throw Error(b(188));
    return t !== e ? null : e;
  }
  for (var n = e, r = t; ; ) {
    var l = n.return;
    if (l === null) break;
    var i = l.alternate;
    if (i === null) {
      if (r = l.return, r !== null) {
        n = r;
        continue;
      }
      break;
    }
    if (l.child === i.child) {
      for (i = l.child; i; ) {
        if (i === n) return Va(l), e;
        if (i === r) return Va(l), t;
        i = i.sibling;
      }
      throw Error(b(188));
    }
    if (n.return !== r.return) n = l, r = i;
    else {
      for (var o = !1, u = l.child; u; ) {
        if (u === n) {
          o = !0, n = l, r = i;
          break;
        }
        if (u === r) {
          o = !0, r = l, n = i;
          break;
        }
        u = u.sibling;
      }
      if (!o) {
        for (u = i.child; u; ) {
          if (u === n) {
            o = !0, n = i, r = l;
            break;
          }
          if (u === r) {
            o = !0, r = i, n = l;
            break;
          }
          u = u.sibling;
        }
        if (!o) throw Error(b(189));
      }
    }
    if (n.alternate !== r) throw Error(b(190));
  }
  if (n.tag !== 3) throw Error(b(188));
  return n.stateNode.current === n ? e : t;
}
function Bu(e) {
  return e = Hf(e), e !== null ? Vu(e) : null;
}
function Vu(e) {
  if (e.tag === 5 || e.tag === 6) return e;
  for (e = e.child; e !== null; ) {
    var t = Vu(e);
    if (t !== null) return t;
    e = e.sibling;
  }
  return null;
}
var Wu = Se.unstable_scheduleCallback, Wa = Se.unstable_cancelCallback, Qf = Se.unstable_shouldYield, Kf = Se.unstable_requestPaint, Y = Se.unstable_now, Yf = Se.unstable_getCurrentPriorityLevel, Io = Se.unstable_ImmediatePriority, Hu = Se.unstable_UserBlockingPriority, al = Se.unstable_NormalPriority, Xf = Se.unstable_LowPriority, Qu = Se.unstable_IdlePriority, Pl = null, Ke = null;
function Jf(e) {
  if (Ke && typeof Ke.onCommitFiberRoot == "function") try {
    Ke.onCommitFiberRoot(Pl, e, void 0, (e.current.flags & 128) === 128);
  } catch {
  }
}
var Ae = Math.clz32 ? Math.clz32 : Zf, Gf = Math.log, qf = Math.LN2;
function Zf(e) {
  return e >>>= 0, e === 0 ? 32 : 31 - (Gf(e) / qf | 0) | 0;
}
var Tr = 64, Rr = 4194304;
function Bn(e) {
  switch (e & -e) {
    case 1:
      return 1;
    case 2:
      return 2;
    case 4:
      return 4;
    case 8:
      return 8;
    case 16:
      return 16;
    case 32:
      return 32;
    case 64:
    case 128:
    case 256:
    case 512:
    case 1024:
    case 2048:
    case 4096:
    case 8192:
    case 16384:
    case 32768:
    case 65536:
    case 131072:
    case 262144:
    case 524288:
    case 1048576:
    case 2097152:
      return e & 4194240;
    case 4194304:
    case 8388608:
    case 16777216:
    case 33554432:
    case 67108864:
      return e & 130023424;
    case 134217728:
      return 134217728;
    case 268435456:
      return 268435456;
    case 536870912:
      return 536870912;
    case 1073741824:
      return 1073741824;
    default:
      return e;
  }
}
function sl(e, t) {
  var n = e.pendingLanes;
  if (n === 0) return 0;
  var r = 0, l = e.suspendedLanes, i = e.pingedLanes, o = n & 268435455;
  if (o !== 0) {
    var u = o & ~l;
    u !== 0 ? r = Bn(u) : (i &= o, i !== 0 && (r = Bn(i)));
  } else o = n & ~l, o !== 0 ? r = Bn(o) : i !== 0 && (r = Bn(i));
  if (r === 0) return 0;
  if (t !== 0 && t !== r && !(t & l) && (l = r & -r, i = t & -t, l >= i || l === 16 && (i & 4194240) !== 0)) return t;
  if (r & 4 && (r |= n & 16), t = e.entangledLanes, t !== 0) for (e = e.entanglements, t &= r; 0 < t; ) n = 31 - Ae(t), l = 1 << n, r |= e[n], t &= ~l;
  return r;
}
function ep(e, t) {
  switch (e) {
    case 1:
    case 2:
    case 4:
      return t + 250;
    case 8:
    case 16:
    case 32:
    case 64:
    case 128:
    case 256:
    case 512:
    case 1024:
    case 2048:
    case 4096:
    case 8192:
    case 16384:
    case 32768:
    case 65536:
    case 131072:
    case 262144:
    case 524288:
    case 1048576:
    case 2097152:
      return t + 5e3;
    case 4194304:
    case 8388608:
    case 16777216:
    case 33554432:
    case 67108864:
      return -1;
    case 134217728:
    case 268435456:
    case 536870912:
    case 1073741824:
      return -1;
    default:
      return -1;
  }
}
function tp(e, t) {
  for (var n = e.suspendedLanes, r = e.pingedLanes, l = e.expirationTimes, i = e.pendingLanes; 0 < i; ) {
    var o = 31 - Ae(i), u = 1 << o, s = l[o];
    s === -1 ? (!(u & n) || u & r) && (l[o] = ep(u, t)) : s <= t && (e.expiredLanes |= u), i &= ~u;
  }
}
function Hi(e) {
  return e = e.pendingLanes & -1073741825, e !== 0 ? e : e & 1073741824 ? 1073741824 : 0;
}
function Ku() {
  var e = Tr;
  return Tr <<= 1, !(Tr & 4194240) && (Tr = 64), e;
}
function ei(e) {
  for (var t = [], n = 0; 31 > n; n++) t.push(e);
  return t;
}
function wr(e, t, n) {
  e.pendingLanes |= t, t !== 536870912 && (e.suspendedLanes = 0, e.pingedLanes = 0), e = e.eventTimes, t = 31 - Ae(t), e[t] = n;
}
function np(e, t) {
  var n = e.pendingLanes & ~t;
  e.pendingLanes = t, e.suspendedLanes = 0, e.pingedLanes = 0, e.expiredLanes &= t, e.mutableReadLanes &= t, e.entangledLanes &= t, t = e.entanglements;
  var r = e.eventTimes;
  for (e = e.expirationTimes; 0 < n; ) {
    var l = 31 - Ae(n), i = 1 << l;
    t[l] = 0, r[l] = -1, e[l] = -1, n &= ~i;
  }
}
function Fo(e, t) {
  var n = e.entangledLanes |= t;
  for (e = e.entanglements; n; ) {
    var r = 31 - Ae(n), l = 1 << r;
    l & t | e[r] & t && (e[r] |= t), n &= ~l;
  }
}
var I = 0;
function Yu(e) {
  return e &= -e, 1 < e ? 4 < e ? e & 268435455 ? 16 : 536870912 : 4 : 1;
}
var Xu, $o, Ju, Gu, qu, Qi = !1, Mr = [], ht = null, gt = null, vt = null, lr = /* @__PURE__ */ new Map(), ir = /* @__PURE__ */ new Map(), ut = [], rp = "mousedown mouseup touchcancel touchend touchstart auxclick dblclick pointercancel pointerdown pointerup dragend dragstart drop compositionend compositionstart keydown keypress keyup input textInput copy cut paste click change contextmenu reset submit".split(" ");
function Ha(e, t) {
  switch (e) {
    case "focusin":
    case "focusout":
      ht = null;
      break;
    case "dragenter":
    case "dragleave":
      gt = null;
      break;
    case "mouseover":
    case "mouseout":
      vt = null;
      break;
    case "pointerover":
    case "pointerout":
      lr.delete(t.pointerId);
      break;
    case "gotpointercapture":
    case "lostpointercapture":
      ir.delete(t.pointerId);
  }
}
function Mn(e, t, n, r, l, i) {
  return e === null || e.nativeEvent !== i ? (e = { blockedOn: t, domEventName: n, eventSystemFlags: r, nativeEvent: i, targetContainers: [l] }, t !== null && (t = br(t), t !== null && $o(t)), e) : (e.eventSystemFlags |= r, t = e.targetContainers, l !== null && t.indexOf(l) === -1 && t.push(l), e);
}
function lp(e, t, n, r, l) {
  switch (t) {
    case "focusin":
      return ht = Mn(ht, e, t, n, r, l), !0;
    case "dragenter":
      return gt = Mn(gt, e, t, n, r, l), !0;
    case "mouseover":
      return vt = Mn(vt, e, t, n, r, l), !0;
    case "pointerover":
      var i = l.pointerId;
      return lr.set(i, Mn(lr.get(i) || null, e, t, n, r, l)), !0;
    case "gotpointercapture":
      return i = l.pointerId, ir.set(i, Mn(ir.get(i) || null, e, t, n, r, l)), !0;
  }
  return !1;
}
function Zu(e) {
  var t = It(e.target);
  if (t !== null) {
    var n = Xt(t);
    if (n !== null) {
      if (t = n.tag, t === 13) {
        if (t = Au(n), t !== null) {
          e.blockedOn = t, qu(e.priority, function() {
            Ju(n);
          });
          return;
        }
      } else if (t === 3 && n.stateNode.current.memoizedState.isDehydrated) {
        e.blockedOn = n.tag === 3 ? n.stateNode.containerInfo : null;
        return;
      }
    }
  }
  e.blockedOn = null;
}
function Yr(e) {
  if (e.blockedOn !== null) return !1;
  for (var t = e.targetContainers; 0 < t.length; ) {
    var n = Ki(e.domEventName, e.eventSystemFlags, t[0], e.nativeEvent);
    if (n === null) {
      n = e.nativeEvent;
      var r = new n.constructor(n.type, n);
      Ai = r, n.target.dispatchEvent(r), Ai = null;
    } else return t = br(n), t !== null && $o(t), e.blockedOn = n, !1;
    t.shift();
  }
  return !0;
}
function Qa(e, t, n) {
  Yr(e) && n.delete(t);
}
function ip() {
  Qi = !1, ht !== null && Yr(ht) && (ht = null), gt !== null && Yr(gt) && (gt = null), vt !== null && Yr(vt) && (vt = null), lr.forEach(Qa), ir.forEach(Qa);
}
function On(e, t) {
  e.blockedOn === t && (e.blockedOn = null, Qi || (Qi = !0, Se.unstable_scheduleCallback(Se.unstable_NormalPriority, ip)));
}
function or(e) {
  function t(l) {
    return On(l, e);
  }
  if (0 < Mr.length) {
    On(Mr[0], e);
    for (var n = 1; n < Mr.length; n++) {
      var r = Mr[n];
      r.blockedOn === e && (r.blockedOn = null);
    }
  }
  for (ht !== null && On(ht, e), gt !== null && On(gt, e), vt !== null && On(vt, e), lr.forEach(t), ir.forEach(t), n = 0; n < ut.length; n++) r = ut[n], r.blockedOn === e && (r.blockedOn = null);
  for (; 0 < ut.length && (n = ut[0], n.blockedOn === null); ) Zu(n), n.blockedOn === null && ut.shift();
}
var mn = lt.ReactCurrentBatchConfig, ul = !0;
function op(e, t, n, r) {
  var l = I, i = mn.transition;
  mn.transition = null;
  try {
    I = 1, Uo(e, t, n, r);
  } finally {
    I = l, mn.transition = i;
  }
}
function ap(e, t, n, r) {
  var l = I, i = mn.transition;
  mn.transition = null;
  try {
    I = 4, Uo(e, t, n, r);
  } finally {
    I = l, mn.transition = i;
  }
}
function Uo(e, t, n, r) {
  if (ul) {
    var l = Ki(e, t, n, r);
    if (l === null) ci(e, t, r, cl, n), Ha(e, r);
    else if (lp(l, e, t, n, r)) r.stopPropagation();
    else if (Ha(e, r), t & 4 && -1 < rp.indexOf(e)) {
      for (; l !== null; ) {
        var i = br(l);
        if (i !== null && Xu(i), i = Ki(e, t, n, r), i === null && ci(e, t, r, cl, n), i === l) break;
        l = i;
      }
      l !== null && r.stopPropagation();
    } else ci(e, t, r, null, n);
  }
}
var cl = null;
function Ki(e, t, n, r) {
  if (cl = null, e = Do(r), e = It(e), e !== null) if (t = Xt(e), t === null) e = null;
  else if (n = t.tag, n === 13) {
    if (e = Au(t), e !== null) return e;
    e = null;
  } else if (n === 3) {
    if (t.stateNode.current.memoizedState.isDehydrated) return t.tag === 3 ? t.stateNode.containerInfo : null;
    e = null;
  } else t !== e && (e = null);
  return cl = e, null;
}
function ec(e) {
  switch (e) {
    case "cancel":
    case "click":
    case "close":
    case "contextmenu":
    case "copy":
    case "cut":
    case "auxclick":
    case "dblclick":
    case "dragend":
    case "dragstart":
    case "drop":
    case "focusin":
    case "focusout":
    case "input":
    case "invalid":
    case "keydown":
    case "keypress":
    case "keyup":
    case "mousedown":
    case "mouseup":
    case "paste":
    case "pause":
    case "play":
    case "pointercancel":
    case "pointerdown":
    case "pointerup":
    case "ratechange":
    case "reset":
    case "resize":
    case "seeked":
    case "submit":
    case "touchcancel":
    case "touchend":
    case "touchstart":
    case "volumechange":
    case "change":
    case "selectionchange":
    case "textInput":
    case "compositionstart":
    case "compositionend":
    case "compositionupdate":
    case "beforeblur":
    case "afterblur":
    case "beforeinput":
    case "blur":
    case "fullscreenchange":
    case "focus":
    case "hashchange":
    case "popstate":
    case "select":
    case "selectstart":
      return 1;
    case "drag":
    case "dragenter":
    case "dragexit":
    case "dragleave":
    case "dragover":
    case "mousemove":
    case "mouseout":
    case "mouseover":
    case "pointermove":
    case "pointerout":
    case "pointerover":
    case "scroll":
    case "toggle":
    case "touchmove":
    case "wheel":
    case "mouseenter":
    case "mouseleave":
    case "pointerenter":
    case "pointerleave":
      return 4;
    case "message":
      switch (Yf()) {
        case Io:
          return 1;
        case Hu:
          return 4;
        case al:
        case Xf:
          return 16;
        case Qu:
          return 536870912;
        default:
          return 16;
      }
    default:
      return 16;
  }
}
var dt = null, Ao = null, Xr = null;
function tc() {
  if (Xr) return Xr;
  var e, t = Ao, n = t.length, r, l = "value" in dt ? dt.value : dt.textContent, i = l.length;
  for (e = 0; e < n && t[e] === l[e]; e++) ;
  var o = n - e;
  for (r = 1; r <= o && t[n - r] === l[i - r]; r++) ;
  return Xr = l.slice(e, 1 < r ? 1 - r : void 0);
}
function Jr(e) {
  var t = e.keyCode;
  return "charCode" in e ? (e = e.charCode, e === 0 && t === 13 && (e = 13)) : e = t, e === 10 && (e = 13), 32 <= e || e === 13 ? e : 0;
}
function Or() {
  return !0;
}
function Ka() {
  return !1;
}
function Ee(e) {
  function t(n, r, l, i, o) {
    this._reactName = n, this._targetInst = l, this.type = r, this.nativeEvent = i, this.target = o, this.currentTarget = null;
    for (var u in e) e.hasOwnProperty(u) && (n = e[u], this[u] = n ? n(i) : i[u]);
    return this.isDefaultPrevented = (i.defaultPrevented != null ? i.defaultPrevented : i.returnValue === !1) ? Or : Ka, this.isPropagationStopped = Ka, this;
  }
  return W(t.prototype, { preventDefault: function() {
    this.defaultPrevented = !0;
    var n = this.nativeEvent;
    n && (n.preventDefault ? n.preventDefault() : typeof n.returnValue != "unknown" && (n.returnValue = !1), this.isDefaultPrevented = Or);
  }, stopPropagation: function() {
    var n = this.nativeEvent;
    n && (n.stopPropagation ? n.stopPropagation() : typeof n.cancelBubble != "unknown" && (n.cancelBubble = !0), this.isPropagationStopped = Or);
  }, persist: function() {
  }, isPersistent: Or }), t;
}
var En = { eventPhase: 0, bubbles: 0, cancelable: 0, timeStamp: function(e) {
  return e.timeStamp || Date.now();
}, defaultPrevented: 0, isTrusted: 0 }, Bo = Ee(En), kr = W({}, En, { view: 0, detail: 0 }), sp = Ee(kr), ti, ni, Dn, Ll = W({}, kr, { screenX: 0, screenY: 0, clientX: 0, clientY: 0, pageX: 0, pageY: 0, ctrlKey: 0, shiftKey: 0, altKey: 0, metaKey: 0, getModifierState: Vo, button: 0, buttons: 0, relatedTarget: function(e) {
  return e.relatedTarget === void 0 ? e.fromElement === e.srcElement ? e.toElement : e.fromElement : e.relatedTarget;
}, movementX: function(e) {
  return "movementX" in e ? e.movementX : (e !== Dn && (Dn && e.type === "mousemove" ? (ti = e.screenX - Dn.screenX, ni = e.screenY - Dn.screenY) : ni = ti = 0, Dn = e), ti);
}, movementY: function(e) {
  return "movementY" in e ? e.movementY : ni;
} }), Ya = Ee(Ll), up = W({}, Ll, { dataTransfer: 0 }), cp = Ee(up), dp = W({}, kr, { relatedTarget: 0 }), ri = Ee(dp), fp = W({}, En, { animationName: 0, elapsedTime: 0, pseudoElement: 0 }), pp = Ee(fp), mp = W({}, En, { clipboardData: function(e) {
  return "clipboardData" in e ? e.clipboardData : window.clipboardData;
} }), hp = Ee(mp), gp = W({}, En, { data: 0 }), Xa = Ee(gp), vp = {
  Esc: "Escape",
  Spacebar: " ",
  Left: "ArrowLeft",
  Up: "ArrowUp",
  Right: "ArrowRight",
  Down: "ArrowDown",
  Del: "Delete",
  Win: "OS",
  Menu: "ContextMenu",
  Apps: "ContextMenu",
  Scroll: "ScrollLock",
  MozPrintableKey: "Unidentified"
}, yp = {
  8: "Backspace",
  9: "Tab",
  12: "Clear",
  13: "Enter",
  16: "Shift",
  17: "Control",
  18: "Alt",
  19: "Pause",
  20: "CapsLock",
  27: "Escape",
  32: " ",
  33: "PageUp",
  34: "PageDown",
  35: "End",
  36: "Home",
  37: "ArrowLeft",
  38: "ArrowUp",
  39: "ArrowRight",
  40: "ArrowDown",
  45: "Insert",
  46: "Delete",
  112: "F1",
  113: "F2",
  114: "F3",
  115: "F4",
  116: "F5",
  117: "F6",
  118: "F7",
  119: "F8",
  120: "F9",
  121: "F10",
  122: "F11",
  123: "F12",
  144: "NumLock",
  145: "ScrollLock",
  224: "Meta"
}, xp = { Alt: "altKey", Control: "ctrlKey", Meta: "metaKey", Shift: "shiftKey" };
function wp(e) {
  var t = this.nativeEvent;
  return t.getModifierState ? t.getModifierState(e) : (e = xp[e]) ? !!t[e] : !1;
}
function Vo() {
  return wp;
}
var kp = W({}, kr, { key: function(e) {
  if (e.key) {
    var t = vp[e.key] || e.key;
    if (t !== "Unidentified") return t;
  }
  return e.type === "keypress" ? (e = Jr(e), e === 13 ? "Enter" : String.fromCharCode(e)) : e.type === "keydown" || e.type === "keyup" ? yp[e.keyCode] || "Unidentified" : "";
}, code: 0, location: 0, ctrlKey: 0, shiftKey: 0, altKey: 0, metaKey: 0, repeat: 0, locale: 0, getModifierState: Vo, charCode: function(e) {
  return e.type === "keypress" ? Jr(e) : 0;
}, keyCode: function(e) {
  return e.type === "keydown" || e.type === "keyup" ? e.keyCode : 0;
}, which: function(e) {
  return e.type === "keypress" ? Jr(e) : e.type === "keydown" || e.type === "keyup" ? e.keyCode : 0;
} }), bp = Ee(kp), jp = W({}, Ll, { pointerId: 0, width: 0, height: 0, pressure: 0, tangentialPressure: 0, tiltX: 0, tiltY: 0, twist: 0, pointerType: 0, isPrimary: 0 }), Ja = Ee(jp), Sp = W({}, kr, { touches: 0, targetTouches: 0, changedTouches: 0, altKey: 0, metaKey: 0, ctrlKey: 0, shiftKey: 0, getModifierState: Vo }), Np = Ee(Sp), Ep = W({}, En, { propertyName: 0, elapsedTime: 0, pseudoElement: 0 }), Cp = Ee(Ep), _p = W({}, Ll, {
  deltaX: function(e) {
    return "deltaX" in e ? e.deltaX : "wheelDeltaX" in e ? -e.wheelDeltaX : 0;
  },
  deltaY: function(e) {
    return "deltaY" in e ? e.deltaY : "wheelDeltaY" in e ? -e.wheelDeltaY : "wheelDelta" in e ? -e.wheelDelta : 0;
  },
  deltaZ: 0,
  deltaMode: 0
}), zp = Ee(_p), Pp = [9, 13, 27, 32], Wo = et && "CompositionEvent" in window, Kn = null;
et && "documentMode" in document && (Kn = document.documentMode);
var Lp = et && "TextEvent" in window && !Kn, nc = et && (!Wo || Kn && 8 < Kn && 11 >= Kn), Ga = " ", qa = !1;
function rc(e, t) {
  switch (e) {
    case "keyup":
      return Pp.indexOf(t.keyCode) !== -1;
    case "keydown":
      return t.keyCode !== 229;
    case "keypress":
    case "mousedown":
    case "focusout":
      return !0;
    default:
      return !1;
  }
}
function lc(e) {
  return e = e.detail, typeof e == "object" && "data" in e ? e.data : null;
}
var en = !1;
function Tp(e, t) {
  switch (e) {
    case "compositionend":
      return lc(t);
    case "keypress":
      return t.which !== 32 ? null : (qa = !0, Ga);
    case "textInput":
      return e = t.data, e === Ga && qa ? null : e;
    default:
      return null;
  }
}
function Rp(e, t) {
  if (en) return e === "compositionend" || !Wo && rc(e, t) ? (e = tc(), Xr = Ao = dt = null, en = !1, e) : null;
  switch (e) {
    case "paste":
      return null;
    case "keypress":
      if (!(t.ctrlKey || t.altKey || t.metaKey) || t.ctrlKey && t.altKey) {
        if (t.char && 1 < t.char.length) return t.char;
        if (t.which) return String.fromCharCode(t.which);
      }
      return null;
    case "compositionend":
      return nc && t.locale !== "ko" ? null : t.data;
    default:
      return null;
  }
}
var Mp = { color: !0, date: !0, datetime: !0, "datetime-local": !0, email: !0, month: !0, number: !0, password: !0, range: !0, search: !0, tel: !0, text: !0, time: !0, url: !0, week: !0 };
function Za(e) {
  var t = e && e.nodeName && e.nodeName.toLowerCase();
  return t === "input" ? !!Mp[e.type] : t === "textarea";
}
function ic(e, t, n, r) {
  Du(r), t = dl(t, "onChange"), 0 < t.length && (n = new Bo("onChange", "change", null, n, r), e.push({ event: n, listeners: t }));
}
var Yn = null, ar = null;
function Op(e) {
  gc(e, 0);
}
function Tl(e) {
  var t = rn(e);
  if (zu(t)) return e;
}
function Dp(e, t) {
  if (e === "change") return t;
}
var oc = !1;
if (et) {
  var li;
  if (et) {
    var ii = "oninput" in document;
    if (!ii) {
      var es = document.createElement("div");
      es.setAttribute("oninput", "return;"), ii = typeof es.oninput == "function";
    }
    li = ii;
  } else li = !1;
  oc = li && (!document.documentMode || 9 < document.documentMode);
}
function ts() {
  Yn && (Yn.detachEvent("onpropertychange", ac), ar = Yn = null);
}
function ac(e) {
  if (e.propertyName === "value" && Tl(ar)) {
    var t = [];
    ic(t, ar, e, Do(e)), Uu(Op, t);
  }
}
function Ip(e, t, n) {
  e === "focusin" ? (ts(), Yn = t, ar = n, Yn.attachEvent("onpropertychange", ac)) : e === "focusout" && ts();
}
function Fp(e) {
  if (e === "selectionchange" || e === "keyup" || e === "keydown") return Tl(ar);
}
function $p(e, t) {
  if (e === "click") return Tl(t);
}
function Up(e, t) {
  if (e === "input" || e === "change") return Tl(t);
}
function Ap(e, t) {
  return e === t && (e !== 0 || 1 / e === 1 / t) || e !== e && t !== t;
}
var Ve = typeof Object.is == "function" ? Object.is : Ap;
function sr(e, t) {
  if (Ve(e, t)) return !0;
  if (typeof e != "object" || e === null || typeof t != "object" || t === null) return !1;
  var n = Object.keys(e), r = Object.keys(t);
  if (n.length !== r.length) return !1;
  for (r = 0; r < n.length; r++) {
    var l = n[r];
    if (!zi.call(t, l) || !Ve(e[l], t[l])) return !1;
  }
  return !0;
}
function ns(e) {
  for (; e && e.firstChild; ) e = e.firstChild;
  return e;
}
function rs(e, t) {
  var n = ns(e);
  e = 0;
  for (var r; n; ) {
    if (n.nodeType === 3) {
      if (r = e + n.textContent.length, e <= t && r >= t) return { node: n, offset: t - e };
      e = r;
    }
    e: {
      for (; n; ) {
        if (n.nextSibling) {
          n = n.nextSibling;
          break e;
        }
        n = n.parentNode;
      }
      n = void 0;
    }
    n = ns(n);
  }
}
function sc(e, t) {
  return e && t ? e === t ? !0 : e && e.nodeType === 3 ? !1 : t && t.nodeType === 3 ? sc(e, t.parentNode) : "contains" in e ? e.contains(t) : e.compareDocumentPosition ? !!(e.compareDocumentPosition(t) & 16) : !1 : !1;
}
function uc() {
  for (var e = window, t = ll(); t instanceof e.HTMLIFrameElement; ) {
    try {
      var n = typeof t.contentWindow.location.href == "string";
    } catch {
      n = !1;
    }
    if (n) e = t.contentWindow;
    else break;
    t = ll(e.document);
  }
  return t;
}
function Ho(e) {
  var t = e && e.nodeName && e.nodeName.toLowerCase();
  return t && (t === "input" && (e.type === "text" || e.type === "search" || e.type === "tel" || e.type === "url" || e.type === "password") || t === "textarea" || e.contentEditable === "true");
}
function Bp(e) {
  var t = uc(), n = e.focusedElem, r = e.selectionRange;
  if (t !== n && n && n.ownerDocument && sc(n.ownerDocument.documentElement, n)) {
    if (r !== null && Ho(n)) {
      if (t = r.start, e = r.end, e === void 0 && (e = t), "selectionStart" in n) n.selectionStart = t, n.selectionEnd = Math.min(e, n.value.length);
      else if (e = (t = n.ownerDocument || document) && t.defaultView || window, e.getSelection) {
        e = e.getSelection();
        var l = n.textContent.length, i = Math.min(r.start, l);
        r = r.end === void 0 ? i : Math.min(r.end, l), !e.extend && i > r && (l = r, r = i, i = l), l = rs(n, i);
        var o = rs(
          n,
          r
        );
        l && o && (e.rangeCount !== 1 || e.anchorNode !== l.node || e.anchorOffset !== l.offset || e.focusNode !== o.node || e.focusOffset !== o.offset) && (t = t.createRange(), t.setStart(l.node, l.offset), e.removeAllRanges(), i > r ? (e.addRange(t), e.extend(o.node, o.offset)) : (t.setEnd(o.node, o.offset), e.addRange(t)));
      }
    }
    for (t = [], e = n; e = e.parentNode; ) e.nodeType === 1 && t.push({ element: e, left: e.scrollLeft, top: e.scrollTop });
    for (typeof n.focus == "function" && n.focus(), n = 0; n < t.length; n++) e = t[n], e.element.scrollLeft = e.left, e.element.scrollTop = e.top;
  }
}
var Vp = et && "documentMode" in document && 11 >= document.documentMode, tn = null, Yi = null, Xn = null, Xi = !1;
function ls(e, t, n) {
  var r = n.window === n ? n.document : n.nodeType === 9 ? n : n.ownerDocument;
  Xi || tn == null || tn !== ll(r) || (r = tn, "selectionStart" in r && Ho(r) ? r = { start: r.selectionStart, end: r.selectionEnd } : (r = (r.ownerDocument && r.ownerDocument.defaultView || window).getSelection(), r = { anchorNode: r.anchorNode, anchorOffset: r.anchorOffset, focusNode: r.focusNode, focusOffset: r.focusOffset }), Xn && sr(Xn, r) || (Xn = r, r = dl(Yi, "onSelect"), 0 < r.length && (t = new Bo("onSelect", "select", null, t, n), e.push({ event: t, listeners: r }), t.target = tn)));
}
function Dr(e, t) {
  var n = {};
  return n[e.toLowerCase()] = t.toLowerCase(), n["Webkit" + e] = "webkit" + t, n["Moz" + e] = "moz" + t, n;
}
var nn = { animationend: Dr("Animation", "AnimationEnd"), animationiteration: Dr("Animation", "AnimationIteration"), animationstart: Dr("Animation", "AnimationStart"), transitionend: Dr("Transition", "TransitionEnd") }, oi = {}, cc = {};
et && (cc = document.createElement("div").style, "AnimationEvent" in window || (delete nn.animationend.animation, delete nn.animationiteration.animation, delete nn.animationstart.animation), "TransitionEvent" in window || delete nn.transitionend.transition);
function Rl(e) {
  if (oi[e]) return oi[e];
  if (!nn[e]) return e;
  var t = nn[e], n;
  for (n in t) if (t.hasOwnProperty(n) && n in cc) return oi[e] = t[n];
  return e;
}
var dc = Rl("animationend"), fc = Rl("animationiteration"), pc = Rl("animationstart"), mc = Rl("transitionend"), hc = /* @__PURE__ */ new Map(), is = "abort auxClick cancel canPlay canPlayThrough click close contextMenu copy cut drag dragEnd dragEnter dragExit dragLeave dragOver dragStart drop durationChange emptied encrypted ended error gotPointerCapture input invalid keyDown keyPress keyUp load loadedData loadedMetadata loadStart lostPointerCapture mouseDown mouseMove mouseOut mouseOver mouseUp paste pause play playing pointerCancel pointerDown pointerMove pointerOut pointerOver pointerUp progress rateChange reset resize seeked seeking stalled submit suspend timeUpdate touchCancel touchEnd touchStart volumeChange scroll toggle touchMove waiting wheel".split(" ");
function Et(e, t) {
  hc.set(e, t), Yt(t, [e]);
}
for (var ai = 0; ai < is.length; ai++) {
  var si = is[ai], Wp = si.toLowerCase(), Hp = si[0].toUpperCase() + si.slice(1);
  Et(Wp, "on" + Hp);
}
Et(dc, "onAnimationEnd");
Et(fc, "onAnimationIteration");
Et(pc, "onAnimationStart");
Et("dblclick", "onDoubleClick");
Et("focusin", "onFocus");
Et("focusout", "onBlur");
Et(mc, "onTransitionEnd");
vn("onMouseEnter", ["mouseout", "mouseover"]);
vn("onMouseLeave", ["mouseout", "mouseover"]);
vn("onPointerEnter", ["pointerout", "pointerover"]);
vn("onPointerLeave", ["pointerout", "pointerover"]);
Yt("onChange", "change click focusin focusout input keydown keyup selectionchange".split(" "));
Yt("onSelect", "focusout contextmenu dragend focusin keydown keyup mousedown mouseup selectionchange".split(" "));
Yt("onBeforeInput", ["compositionend", "keypress", "textInput", "paste"]);
Yt("onCompositionEnd", "compositionend focusout keydown keypress keyup mousedown".split(" "));
Yt("onCompositionStart", "compositionstart focusout keydown keypress keyup mousedown".split(" "));
Yt("onCompositionUpdate", "compositionupdate focusout keydown keypress keyup mousedown".split(" "));
var Vn = "abort canplay canplaythrough durationchange emptied encrypted ended error loadeddata loadedmetadata loadstart pause play playing progress ratechange resize seeked seeking stalled suspend timeupdate volumechange waiting".split(" "), Qp = new Set("cancel close invalid load scroll toggle".split(" ").concat(Vn));
function os(e, t, n) {
  var r = e.type || "unknown-event";
  e.currentTarget = n, Wf(r, t, void 0, e), e.currentTarget = null;
}
function gc(e, t) {
  t = (t & 4) !== 0;
  for (var n = 0; n < e.length; n++) {
    var r = e[n], l = r.event;
    r = r.listeners;
    e: {
      var i = void 0;
      if (t) for (var o = r.length - 1; 0 <= o; o--) {
        var u = r[o], s = u.instance, c = u.currentTarget;
        if (u = u.listener, s !== i && l.isPropagationStopped()) break e;
        os(l, u, c), i = s;
      }
      else for (o = 0; o < r.length; o++) {
        if (u = r[o], s = u.instance, c = u.currentTarget, u = u.listener, s !== i && l.isPropagationStopped()) break e;
        os(l, u, c), i = s;
      }
    }
  }
  if (ol) throw e = Wi, ol = !1, Wi = null, e;
}
function $(e, t) {
  var n = t[eo];
  n === void 0 && (n = t[eo] = /* @__PURE__ */ new Set());
  var r = e + "__bubble";
  n.has(r) || (vc(t, e, 2, !1), n.add(r));
}
function ui(e, t, n) {
  var r = 0;
  t && (r |= 4), vc(n, e, r, t);
}
var Ir = "_reactListening" + Math.random().toString(36).slice(2);
function ur(e) {
  if (!e[Ir]) {
    e[Ir] = !0, Su.forEach(function(n) {
      n !== "selectionchange" && (Qp.has(n) || ui(n, !1, e), ui(n, !0, e));
    });
    var t = e.nodeType === 9 ? e : e.ownerDocument;
    t === null || t[Ir] || (t[Ir] = !0, ui("selectionchange", !1, t));
  }
}
function vc(e, t, n, r) {
  switch (ec(t)) {
    case 1:
      var l = op;
      break;
    case 4:
      l = ap;
      break;
    default:
      l = Uo;
  }
  n = l.bind(null, t, n, e), l = void 0, !Vi || t !== "touchstart" && t !== "touchmove" && t !== "wheel" || (l = !0), r ? l !== void 0 ? e.addEventListener(t, n, { capture: !0, passive: l }) : e.addEventListener(t, n, !0) : l !== void 0 ? e.addEventListener(t, n, { passive: l }) : e.addEventListener(t, n, !1);
}
function ci(e, t, n, r, l) {
  var i = r;
  if (!(t & 1) && !(t & 2) && r !== null) e: for (; ; ) {
    if (r === null) return;
    var o = r.tag;
    if (o === 3 || o === 4) {
      var u = r.stateNode.containerInfo;
      if (u === l || u.nodeType === 8 && u.parentNode === l) break;
      if (o === 4) for (o = r.return; o !== null; ) {
        var s = o.tag;
        if ((s === 3 || s === 4) && (s = o.stateNode.containerInfo, s === l || s.nodeType === 8 && s.parentNode === l)) return;
        o = o.return;
      }
      for (; u !== null; ) {
        if (o = It(u), o === null) return;
        if (s = o.tag, s === 5 || s === 6) {
          r = i = o;
          continue e;
        }
        u = u.parentNode;
      }
    }
    r = r.return;
  }
  Uu(function() {
    var c = i, p = Do(n), d = [];
    e: {
      var m = hc.get(e);
      if (m !== void 0) {
        var h = Bo, y = e;
        switch (e) {
          case "keypress":
            if (Jr(n) === 0) break e;
          case "keydown":
          case "keyup":
            h = bp;
            break;
          case "focusin":
            y = "focus", h = ri;
            break;
          case "focusout":
            y = "blur", h = ri;
            break;
          case "beforeblur":
          case "afterblur":
            h = ri;
            break;
          case "click":
            if (n.button === 2) break e;
          case "auxclick":
          case "dblclick":
          case "mousedown":
          case "mousemove":
          case "mouseup":
          case "mouseout":
          case "mouseover":
          case "contextmenu":
            h = Ya;
            break;
          case "drag":
          case "dragend":
          case "dragenter":
          case "dragexit":
          case "dragleave":
          case "dragover":
          case "dragstart":
          case "drop":
            h = cp;
            break;
          case "touchcancel":
          case "touchend":
          case "touchmove":
          case "touchstart":
            h = Np;
            break;
          case dc:
          case fc:
          case pc:
            h = pp;
            break;
          case mc:
            h = Cp;
            break;
          case "scroll":
            h = sp;
            break;
          case "wheel":
            h = zp;
            break;
          case "copy":
          case "cut":
          case "paste":
            h = hp;
            break;
          case "gotpointercapture":
          case "lostpointercapture":
          case "pointercancel":
          case "pointerdown":
          case "pointermove":
          case "pointerout":
          case "pointerover":
          case "pointerup":
            h = Ja;
        }
        var x = (t & 4) !== 0, N = !x && e === "scroll", g = x ? m !== null ? m + "Capture" : null : m;
        x = [];
        for (var f = c, v; f !== null; ) {
          v = f;
          var w = v.stateNode;
          if (v.tag === 5 && w !== null && (v = w, g !== null && (w = rr(f, g), w != null && x.push(cr(f, w, v)))), N) break;
          f = f.return;
        }
        0 < x.length && (m = new h(m, y, null, n, p), d.push({ event: m, listeners: x }));
      }
    }
    if (!(t & 7)) {
      e: {
        if (m = e === "mouseover" || e === "pointerover", h = e === "mouseout" || e === "pointerout", m && n !== Ai && (y = n.relatedTarget || n.fromElement) && (It(y) || y[tt])) break e;
        if ((h || m) && (m = p.window === p ? p : (m = p.ownerDocument) ? m.defaultView || m.parentWindow : window, h ? (y = n.relatedTarget || n.toElement, h = c, y = y ? It(y) : null, y !== null && (N = Xt(y), y !== N || y.tag !== 5 && y.tag !== 6) && (y = null)) : (h = null, y = c), h !== y)) {
          if (x = Ya, w = "onMouseLeave", g = "onMouseEnter", f = "mouse", (e === "pointerout" || e === "pointerover") && (x = Ja, w = "onPointerLeave", g = "onPointerEnter", f = "pointer"), N = h == null ? m : rn(h), v = y == null ? m : rn(y), m = new x(w, f + "leave", h, n, p), m.target = N, m.relatedTarget = v, w = null, It(p) === c && (x = new x(g, f + "enter", y, n, p), x.target = v, x.relatedTarget = N, w = x), N = w, h && y) t: {
            for (x = h, g = y, f = 0, v = x; v; v = Gt(v)) f++;
            for (v = 0, w = g; w; w = Gt(w)) v++;
            for (; 0 < f - v; ) x = Gt(x), f--;
            for (; 0 < v - f; ) g = Gt(g), v--;
            for (; f--; ) {
              if (x === g || g !== null && x === g.alternate) break t;
              x = Gt(x), g = Gt(g);
            }
            x = null;
          }
          else x = null;
          h !== null && as(d, m, h, x, !1), y !== null && N !== null && as(d, N, y, x, !0);
        }
      }
      e: {
        if (m = c ? rn(c) : window, h = m.nodeName && m.nodeName.toLowerCase(), h === "select" || h === "input" && m.type === "file") var j = Dp;
        else if (Za(m)) if (oc) j = Up;
        else {
          j = Fp;
          var S = Ip;
        }
        else (h = m.nodeName) && h.toLowerCase() === "input" && (m.type === "checkbox" || m.type === "radio") && (j = $p);
        if (j && (j = j(e, c))) {
          ic(d, j, n, p);
          break e;
        }
        S && S(e, m, c), e === "focusout" && (S = m._wrapperState) && S.controlled && m.type === "number" && Di(m, "number", m.value);
      }
      switch (S = c ? rn(c) : window, e) {
        case "focusin":
          (Za(S) || S.contentEditable === "true") && (tn = S, Yi = c, Xn = null);
          break;
        case "focusout":
          Xn = Yi = tn = null;
          break;
        case "mousedown":
          Xi = !0;
          break;
        case "contextmenu":
        case "mouseup":
        case "dragend":
          Xi = !1, ls(d, n, p);
          break;
        case "selectionchange":
          if (Vp) break;
        case "keydown":
        case "keyup":
          ls(d, n, p);
      }
      var C;
      if (Wo) e: {
        switch (e) {
          case "compositionstart":
            var z = "onCompositionStart";
            break e;
          case "compositionend":
            z = "onCompositionEnd";
            break e;
          case "compositionupdate":
            z = "onCompositionUpdate";
            break e;
        }
        z = void 0;
      }
      else en ? rc(e, n) && (z = "onCompositionEnd") : e === "keydown" && n.keyCode === 229 && (z = "onCompositionStart");
      z && (nc && n.locale !== "ko" && (en || z !== "onCompositionStart" ? z === "onCompositionEnd" && en && (C = tc()) : (dt = p, Ao = "value" in dt ? dt.value : dt.textContent, en = !0)), S = dl(c, z), 0 < S.length && (z = new Xa(z, e, null, n, p), d.push({ event: z, listeners: S }), C ? z.data = C : (C = lc(n), C !== null && (z.data = C)))), (C = Lp ? Tp(e, n) : Rp(e, n)) && (c = dl(c, "onBeforeInput"), 0 < c.length && (p = new Xa("onBeforeInput", "beforeinput", null, n, p), d.push({ event: p, listeners: c }), p.data = C));
    }
    gc(d, t);
  });
}
function cr(e, t, n) {
  return { instance: e, listener: t, currentTarget: n };
}
function dl(e, t) {
  for (var n = t + "Capture", r = []; e !== null; ) {
    var l = e, i = l.stateNode;
    l.tag === 5 && i !== null && (l = i, i = rr(e, n), i != null && r.unshift(cr(e, i, l)), i = rr(e, t), i != null && r.push(cr(e, i, l))), e = e.return;
  }
  return r;
}
function Gt(e) {
  if (e === null) return null;
  do
    e = e.return;
  while (e && e.tag !== 5);
  return e || null;
}
function as(e, t, n, r, l) {
  for (var i = t._reactName, o = []; n !== null && n !== r; ) {
    var u = n, s = u.alternate, c = u.stateNode;
    if (s !== null && s === r) break;
    u.tag === 5 && c !== null && (u = c, l ? (s = rr(n, i), s != null && o.unshift(cr(n, s, u))) : l || (s = rr(n, i), s != null && o.push(cr(n, s, u)))), n = n.return;
  }
  o.length !== 0 && e.push({ event: t, listeners: o });
}
var Kp = /\r\n?/g, Yp = /\u0000|\uFFFD/g;
function ss(e) {
  return (typeof e == "string" ? e : "" + e).replace(Kp, `
`).replace(Yp, "");
}
function Fr(e, t, n) {
  if (t = ss(t), ss(e) !== t && n) throw Error(b(425));
}
function fl() {
}
var Ji = null, Gi = null;
function qi(e, t) {
  return e === "textarea" || e === "noscript" || typeof t.children == "string" || typeof t.children == "number" || typeof t.dangerouslySetInnerHTML == "object" && t.dangerouslySetInnerHTML !== null && t.dangerouslySetInnerHTML.__html != null;
}
var Zi = typeof setTimeout == "function" ? setTimeout : void 0, Xp = typeof clearTimeout == "function" ? clearTimeout : void 0, us = typeof Promise == "function" ? Promise : void 0, Jp = typeof queueMicrotask == "function" ? queueMicrotask : typeof us < "u" ? function(e) {
  return us.resolve(null).then(e).catch(Gp);
} : Zi;
function Gp(e) {
  setTimeout(function() {
    throw e;
  });
}
function di(e, t) {
  var n = t, r = 0;
  do {
    var l = n.nextSibling;
    if (e.removeChild(n), l && l.nodeType === 8) if (n = l.data, n === "/$") {
      if (r === 0) {
        e.removeChild(l), or(t);
        return;
      }
      r--;
    } else n !== "$" && n !== "$?" && n !== "$!" || r++;
    n = l;
  } while (n);
  or(t);
}
function yt(e) {
  for (; e != null; e = e.nextSibling) {
    var t = e.nodeType;
    if (t === 1 || t === 3) break;
    if (t === 8) {
      if (t = e.data, t === "$" || t === "$!" || t === "$?") break;
      if (t === "/$") return null;
    }
  }
  return e;
}
function cs(e) {
  e = e.previousSibling;
  for (var t = 0; e; ) {
    if (e.nodeType === 8) {
      var n = e.data;
      if (n === "$" || n === "$!" || n === "$?") {
        if (t === 0) return e;
        t--;
      } else n === "/$" && t++;
    }
    e = e.previousSibling;
  }
  return null;
}
var Cn = Math.random().toString(36).slice(2), Qe = "__reactFiber$" + Cn, dr = "__reactProps$" + Cn, tt = "__reactContainer$" + Cn, eo = "__reactEvents$" + Cn, qp = "__reactListeners$" + Cn, Zp = "__reactHandles$" + Cn;
function It(e) {
  var t = e[Qe];
  if (t) return t;
  for (var n = e.parentNode; n; ) {
    if (t = n[tt] || n[Qe]) {
      if (n = t.alternate, t.child !== null || n !== null && n.child !== null) for (e = cs(e); e !== null; ) {
        if (n = e[Qe]) return n;
        e = cs(e);
      }
      return t;
    }
    e = n, n = e.parentNode;
  }
  return null;
}
function br(e) {
  return e = e[Qe] || e[tt], !e || e.tag !== 5 && e.tag !== 6 && e.tag !== 13 && e.tag !== 3 ? null : e;
}
function rn(e) {
  if (e.tag === 5 || e.tag === 6) return e.stateNode;
  throw Error(b(33));
}
function Ml(e) {
  return e[dr] || null;
}
var to = [], ln = -1;
function Ct(e) {
  return { current: e };
}
function U(e) {
  0 > ln || (e.current = to[ln], to[ln] = null, ln--);
}
function F(e, t) {
  ln++, to[ln] = e.current, e.current = t;
}
var Nt = {}, ue = Ct(Nt), ve = Ct(!1), Vt = Nt;
function yn(e, t) {
  var n = e.type.contextTypes;
  if (!n) return Nt;
  var r = e.stateNode;
  if (r && r.__reactInternalMemoizedUnmaskedChildContext === t) return r.__reactInternalMemoizedMaskedChildContext;
  var l = {}, i;
  for (i in n) l[i] = t[i];
  return r && (e = e.stateNode, e.__reactInternalMemoizedUnmaskedChildContext = t, e.__reactInternalMemoizedMaskedChildContext = l), l;
}
function ye(e) {
  return e = e.childContextTypes, e != null;
}
function pl() {
  U(ve), U(ue);
}
function ds(e, t, n) {
  if (ue.current !== Nt) throw Error(b(168));
  F(ue, t), F(ve, n);
}
function yc(e, t, n) {
  var r = e.stateNode;
  if (t = t.childContextTypes, typeof r.getChildContext != "function") return n;
  r = r.getChildContext();
  for (var l in r) if (!(l in t)) throw Error(b(108, If(e) || "Unknown", l));
  return W({}, n, r);
}
function ml(e) {
  return e = (e = e.stateNode) && e.__reactInternalMemoizedMergedChildContext || Nt, Vt = ue.current, F(ue, e), F(ve, ve.current), !0;
}
function fs(e, t, n) {
  var r = e.stateNode;
  if (!r) throw Error(b(169));
  n ? (e = yc(e, t, Vt), r.__reactInternalMemoizedMergedChildContext = e, U(ve), U(ue), F(ue, e)) : U(ve), F(ve, n);
}
var Je = null, Ol = !1, fi = !1;
function xc(e) {
  Je === null ? Je = [e] : Je.push(e);
}
function em(e) {
  Ol = !0, xc(e);
}
function _t() {
  if (!fi && Je !== null) {
    fi = !0;
    var e = 0, t = I;
    try {
      var n = Je;
      for (I = 1; e < n.length; e++) {
        var r = n[e];
        do
          r = r(!0);
        while (r !== null);
      }
      Je = null, Ol = !1;
    } catch (l) {
      throw Je !== null && (Je = Je.slice(e + 1)), Wu(Io, _t), l;
    } finally {
      I = t, fi = !1;
    }
  }
  return null;
}
var on = [], an = 0, hl = null, gl = 0, Ce = [], _e = 0, Wt = null, Ge = 1, qe = "";
function Ot(e, t) {
  on[an++] = gl, on[an++] = hl, hl = e, gl = t;
}
function wc(e, t, n) {
  Ce[_e++] = Ge, Ce[_e++] = qe, Ce[_e++] = Wt, Wt = e;
  var r = Ge;
  e = qe;
  var l = 32 - Ae(r) - 1;
  r &= ~(1 << l), n += 1;
  var i = 32 - Ae(t) + l;
  if (30 < i) {
    var o = l - l % 5;
    i = (r & (1 << o) - 1).toString(32), r >>= o, l -= o, Ge = 1 << 32 - Ae(t) + l | n << l | r, qe = i + e;
  } else Ge = 1 << i | n << l | r, qe = e;
}
function Qo(e) {
  e.return !== null && (Ot(e, 1), wc(e, 1, 0));
}
function Ko(e) {
  for (; e === hl; ) hl = on[--an], on[an] = null, gl = on[--an], on[an] = null;
  for (; e === Wt; ) Wt = Ce[--_e], Ce[_e] = null, qe = Ce[--_e], Ce[_e] = null, Ge = Ce[--_e], Ce[_e] = null;
}
var je = null, be = null, A = !1, $e = null;
function kc(e, t) {
  var n = ze(5, null, null, 0);
  n.elementType = "DELETED", n.stateNode = t, n.return = e, t = e.deletions, t === null ? (e.deletions = [n], e.flags |= 16) : t.push(n);
}
function ps(e, t) {
  switch (e.tag) {
    case 5:
      var n = e.type;
      return t = t.nodeType !== 1 || n.toLowerCase() !== t.nodeName.toLowerCase() ? null : t, t !== null ? (e.stateNode = t, je = e, be = yt(t.firstChild), !0) : !1;
    case 6:
      return t = e.pendingProps === "" || t.nodeType !== 3 ? null : t, t !== null ? (e.stateNode = t, je = e, be = null, !0) : !1;
    case 13:
      return t = t.nodeType !== 8 ? null : t, t !== null ? (n = Wt !== null ? { id: Ge, overflow: qe } : null, e.memoizedState = { dehydrated: t, treeContext: n, retryLane: 1073741824 }, n = ze(18, null, null, 0), n.stateNode = t, n.return = e, e.child = n, je = e, be = null, !0) : !1;
    default:
      return !1;
  }
}
function no(e) {
  return (e.mode & 1) !== 0 && (e.flags & 128) === 0;
}
function ro(e) {
  if (A) {
    var t = be;
    if (t) {
      var n = t;
      if (!ps(e, t)) {
        if (no(e)) throw Error(b(418));
        t = yt(n.nextSibling);
        var r = je;
        t && ps(e, t) ? kc(r, n) : (e.flags = e.flags & -4097 | 2, A = !1, je = e);
      }
    } else {
      if (no(e)) throw Error(b(418));
      e.flags = e.flags & -4097 | 2, A = !1, je = e;
    }
  }
}
function ms(e) {
  for (e = e.return; e !== null && e.tag !== 5 && e.tag !== 3 && e.tag !== 13; ) e = e.return;
  je = e;
}
function $r(e) {
  if (e !== je) return !1;
  if (!A) return ms(e), A = !0, !1;
  var t;
  if ((t = e.tag !== 3) && !(t = e.tag !== 5) && (t = e.type, t = t !== "head" && t !== "body" && !qi(e.type, e.memoizedProps)), t && (t = be)) {
    if (no(e)) throw bc(), Error(b(418));
    for (; t; ) kc(e, t), t = yt(t.nextSibling);
  }
  if (ms(e), e.tag === 13) {
    if (e = e.memoizedState, e = e !== null ? e.dehydrated : null, !e) throw Error(b(317));
    e: {
      for (e = e.nextSibling, t = 0; e; ) {
        if (e.nodeType === 8) {
          var n = e.data;
          if (n === "/$") {
            if (t === 0) {
              be = yt(e.nextSibling);
              break e;
            }
            t--;
          } else n !== "$" && n !== "$!" && n !== "$?" || t++;
        }
        e = e.nextSibling;
      }
      be = null;
    }
  } else be = je ? yt(e.stateNode.nextSibling) : null;
  return !0;
}
function bc() {
  for (var e = be; e; ) e = yt(e.nextSibling);
}
function xn() {
  be = je = null, A = !1;
}
function Yo(e) {
  $e === null ? $e = [e] : $e.push(e);
}
var tm = lt.ReactCurrentBatchConfig;
function In(e, t, n) {
  if (e = n.ref, e !== null && typeof e != "function" && typeof e != "object") {
    if (n._owner) {
      if (n = n._owner, n) {
        if (n.tag !== 1) throw Error(b(309));
        var r = n.stateNode;
      }
      if (!r) throw Error(b(147, e));
      var l = r, i = "" + e;
      return t !== null && t.ref !== null && typeof t.ref == "function" && t.ref._stringRef === i ? t.ref : (t = function(o) {
        var u = l.refs;
        o === null ? delete u[i] : u[i] = o;
      }, t._stringRef = i, t);
    }
    if (typeof e != "string") throw Error(b(284));
    if (!n._owner) throw Error(b(290, e));
  }
  return e;
}
function Ur(e, t) {
  throw e = Object.prototype.toString.call(t), Error(b(31, e === "[object Object]" ? "object with keys {" + Object.keys(t).join(", ") + "}" : e));
}
function hs(e) {
  var t = e._init;
  return t(e._payload);
}
function jc(e) {
  function t(g, f) {
    if (e) {
      var v = g.deletions;
      v === null ? (g.deletions = [f], g.flags |= 16) : v.push(f);
    }
  }
  function n(g, f) {
    if (!e) return null;
    for (; f !== null; ) t(g, f), f = f.sibling;
    return null;
  }
  function r(g, f) {
    for (g = /* @__PURE__ */ new Map(); f !== null; ) f.key !== null ? g.set(f.key, f) : g.set(f.index, f), f = f.sibling;
    return g;
  }
  function l(g, f) {
    return g = bt(g, f), g.index = 0, g.sibling = null, g;
  }
  function i(g, f, v) {
    return g.index = v, e ? (v = g.alternate, v !== null ? (v = v.index, v < f ? (g.flags |= 2, f) : v) : (g.flags |= 2, f)) : (g.flags |= 1048576, f);
  }
  function o(g) {
    return e && g.alternate === null && (g.flags |= 2), g;
  }
  function u(g, f, v, w) {
    return f === null || f.tag !== 6 ? (f = xi(v, g.mode, w), f.return = g, f) : (f = l(f, v), f.return = g, f);
  }
  function s(g, f, v, w) {
    var j = v.type;
    return j === Zt ? p(g, f, v.props.children, w, v.key) : f !== null && (f.elementType === j || typeof j == "object" && j !== null && j.$$typeof === at && hs(j) === f.type) ? (w = l(f, v.props), w.ref = In(g, f, v), w.return = g, w) : (w = rl(v.type, v.key, v.props, null, g.mode, w), w.ref = In(g, f, v), w.return = g, w);
  }
  function c(g, f, v, w) {
    return f === null || f.tag !== 4 || f.stateNode.containerInfo !== v.containerInfo || f.stateNode.implementation !== v.implementation ? (f = wi(v, g.mode, w), f.return = g, f) : (f = l(f, v.children || []), f.return = g, f);
  }
  function p(g, f, v, w, j) {
    return f === null || f.tag !== 7 ? (f = At(v, g.mode, w, j), f.return = g, f) : (f = l(f, v), f.return = g, f);
  }
  function d(g, f, v) {
    if (typeof f == "string" && f !== "" || typeof f == "number") return f = xi("" + f, g.mode, v), f.return = g, f;
    if (typeof f == "object" && f !== null) {
      switch (f.$$typeof) {
        case zr:
          return v = rl(f.type, f.key, f.props, null, g.mode, v), v.ref = In(g, null, f), v.return = g, v;
        case qt:
          return f = wi(f, g.mode, v), f.return = g, f;
        case at:
          var w = f._init;
          return d(g, w(f._payload), v);
      }
      if (An(f) || Tn(f)) return f = At(f, g.mode, v, null), f.return = g, f;
      Ur(g, f);
    }
    return null;
  }
  function m(g, f, v, w) {
    var j = f !== null ? f.key : null;
    if (typeof v == "string" && v !== "" || typeof v == "number") return j !== null ? null : u(g, f, "" + v, w);
    if (typeof v == "object" && v !== null) {
      switch (v.$$typeof) {
        case zr:
          return v.key === j ? s(g, f, v, w) : null;
        case qt:
          return v.key === j ? c(g, f, v, w) : null;
        case at:
          return j = v._init, m(
            g,
            f,
            j(v._payload),
            w
          );
      }
      if (An(v) || Tn(v)) return j !== null ? null : p(g, f, v, w, null);
      Ur(g, v);
    }
    return null;
  }
  function h(g, f, v, w, j) {
    if (typeof w == "string" && w !== "" || typeof w == "number") return g = g.get(v) || null, u(f, g, "" + w, j);
    if (typeof w == "object" && w !== null) {
      switch (w.$$typeof) {
        case zr:
          return g = g.get(w.key === null ? v : w.key) || null, s(f, g, w, j);
        case qt:
          return g = g.get(w.key === null ? v : w.key) || null, c(f, g, w, j);
        case at:
          var S = w._init;
          return h(g, f, v, S(w._payload), j);
      }
      if (An(w) || Tn(w)) return g = g.get(v) || null, p(f, g, w, j, null);
      Ur(f, w);
    }
    return null;
  }
  function y(g, f, v, w) {
    for (var j = null, S = null, C = f, z = f = 0, L = null; C !== null && z < v.length; z++) {
      C.index > z ? (L = C, C = null) : L = C.sibling;
      var R = m(g, C, v[z], w);
      if (R === null) {
        C === null && (C = L);
        break;
      }
      e && C && R.alternate === null && t(g, C), f = i(R, f, z), S === null ? j = R : S.sibling = R, S = R, C = L;
    }
    if (z === v.length) return n(g, C), A && Ot(g, z), j;
    if (C === null) {
      for (; z < v.length; z++) C = d(g, v[z], w), C !== null && (f = i(C, f, z), S === null ? j = C : S.sibling = C, S = C);
      return A && Ot(g, z), j;
    }
    for (C = r(g, C); z < v.length; z++) L = h(C, g, z, v[z], w), L !== null && (e && L.alternate !== null && C.delete(L.key === null ? z : L.key), f = i(L, f, z), S === null ? j = L : S.sibling = L, S = L);
    return e && C.forEach(function(Re) {
      return t(g, Re);
    }), A && Ot(g, z), j;
  }
  function x(g, f, v, w) {
    var j = Tn(v);
    if (typeof j != "function") throw Error(b(150));
    if (v = j.call(v), v == null) throw Error(b(151));
    for (var S = j = null, C = f, z = f = 0, L = null, R = v.next(); C !== null && !R.done; z++, R = v.next()) {
      C.index > z ? (L = C, C = null) : L = C.sibling;
      var Re = m(g, C, R.value, w);
      if (Re === null) {
        C === null && (C = L);
        break;
      }
      e && C && Re.alternate === null && t(g, C), f = i(Re, f, z), S === null ? j = Re : S.sibling = Re, S = Re, C = L;
    }
    if (R.done) return n(
      g,
      C
    ), A && Ot(g, z), j;
    if (C === null) {
      for (; !R.done; z++, R = v.next()) R = d(g, R.value, w), R !== null && (f = i(R, f, z), S === null ? j = R : S.sibling = R, S = R);
      return A && Ot(g, z), j;
    }
    for (C = r(g, C); !R.done; z++, R = v.next()) R = h(C, g, z, R.value, w), R !== null && (e && R.alternate !== null && C.delete(R.key === null ? z : R.key), f = i(R, f, z), S === null ? j = R : S.sibling = R, S = R);
    return e && C.forEach(function(Pn) {
      return t(g, Pn);
    }), A && Ot(g, z), j;
  }
  function N(g, f, v, w) {
    if (typeof v == "object" && v !== null && v.type === Zt && v.key === null && (v = v.props.children), typeof v == "object" && v !== null) {
      switch (v.$$typeof) {
        case zr:
          e: {
            for (var j = v.key, S = f; S !== null; ) {
              if (S.key === j) {
                if (j = v.type, j === Zt) {
                  if (S.tag === 7) {
                    n(g, S.sibling), f = l(S, v.props.children), f.return = g, g = f;
                    break e;
                  }
                } else if (S.elementType === j || typeof j == "object" && j !== null && j.$$typeof === at && hs(j) === S.type) {
                  n(g, S.sibling), f = l(S, v.props), f.ref = In(g, S, v), f.return = g, g = f;
                  break e;
                }
                n(g, S);
                break;
              } else t(g, S);
              S = S.sibling;
            }
            v.type === Zt ? (f = At(v.props.children, g.mode, w, v.key), f.return = g, g = f) : (w = rl(v.type, v.key, v.props, null, g.mode, w), w.ref = In(g, f, v), w.return = g, g = w);
          }
          return o(g);
        case qt:
          e: {
            for (S = v.key; f !== null; ) {
              if (f.key === S) if (f.tag === 4 && f.stateNode.containerInfo === v.containerInfo && f.stateNode.implementation === v.implementation) {
                n(g, f.sibling), f = l(f, v.children || []), f.return = g, g = f;
                break e;
              } else {
                n(g, f);
                break;
              }
              else t(g, f);
              f = f.sibling;
            }
            f = wi(v, g.mode, w), f.return = g, g = f;
          }
          return o(g);
        case at:
          return S = v._init, N(g, f, S(v._payload), w);
      }
      if (An(v)) return y(g, f, v, w);
      if (Tn(v)) return x(g, f, v, w);
      Ur(g, v);
    }
    return typeof v == "string" && v !== "" || typeof v == "number" ? (v = "" + v, f !== null && f.tag === 6 ? (n(g, f.sibling), f = l(f, v), f.return = g, g = f) : (n(g, f), f = xi(v, g.mode, w), f.return = g, g = f), o(g)) : n(g, f);
  }
  return N;
}
var wn = jc(!0), Sc = jc(!1), vl = Ct(null), yl = null, sn = null, Xo = null;
function Jo() {
  Xo = sn = yl = null;
}
function Go(e) {
  var t = vl.current;
  U(vl), e._currentValue = t;
}
function lo(e, t, n) {
  for (; e !== null; ) {
    var r = e.alternate;
    if ((e.childLanes & t) !== t ? (e.childLanes |= t, r !== null && (r.childLanes |= t)) : r !== null && (r.childLanes & t) !== t && (r.childLanes |= t), e === n) break;
    e = e.return;
  }
}
function hn(e, t) {
  yl = e, Xo = sn = null, e = e.dependencies, e !== null && e.firstContext !== null && (e.lanes & t && (ge = !0), e.firstContext = null);
}
function Le(e) {
  var t = e._currentValue;
  if (Xo !== e) if (e = { context: e, memoizedValue: t, next: null }, sn === null) {
    if (yl === null) throw Error(b(308));
    sn = e, yl.dependencies = { lanes: 0, firstContext: e };
  } else sn = sn.next = e;
  return t;
}
var Ft = null;
function qo(e) {
  Ft === null ? Ft = [e] : Ft.push(e);
}
function Nc(e, t, n, r) {
  var l = t.interleaved;
  return l === null ? (n.next = n, qo(t)) : (n.next = l.next, l.next = n), t.interleaved = n, nt(e, r);
}
function nt(e, t) {
  e.lanes |= t;
  var n = e.alternate;
  for (n !== null && (n.lanes |= t), n = e, e = e.return; e !== null; ) e.childLanes |= t, n = e.alternate, n !== null && (n.childLanes |= t), n = e, e = e.return;
  return n.tag === 3 ? n.stateNode : null;
}
var st = !1;
function Zo(e) {
  e.updateQueue = { baseState: e.memoizedState, firstBaseUpdate: null, lastBaseUpdate: null, shared: { pending: null, interleaved: null, lanes: 0 }, effects: null };
}
function Ec(e, t) {
  e = e.updateQueue, t.updateQueue === e && (t.updateQueue = { baseState: e.baseState, firstBaseUpdate: e.firstBaseUpdate, lastBaseUpdate: e.lastBaseUpdate, shared: e.shared, effects: e.effects });
}
function Ze(e, t) {
  return { eventTime: e, lane: t, tag: 0, payload: null, callback: null, next: null };
}
function xt(e, t, n) {
  var r = e.updateQueue;
  if (r === null) return null;
  if (r = r.shared, O & 2) {
    var l = r.pending;
    return l === null ? t.next = t : (t.next = l.next, l.next = t), r.pending = t, nt(e, n);
  }
  return l = r.interleaved, l === null ? (t.next = t, qo(r)) : (t.next = l.next, l.next = t), r.interleaved = t, nt(e, n);
}
function Gr(e, t, n) {
  if (t = t.updateQueue, t !== null && (t = t.shared, (n & 4194240) !== 0)) {
    var r = t.lanes;
    r &= e.pendingLanes, n |= r, t.lanes = n, Fo(e, n);
  }
}
function gs(e, t) {
  var n = e.updateQueue, r = e.alternate;
  if (r !== null && (r = r.updateQueue, n === r)) {
    var l = null, i = null;
    if (n = n.firstBaseUpdate, n !== null) {
      do {
        var o = { eventTime: n.eventTime, lane: n.lane, tag: n.tag, payload: n.payload, callback: n.callback, next: null };
        i === null ? l = i = o : i = i.next = o, n = n.next;
      } while (n !== null);
      i === null ? l = i = t : i = i.next = t;
    } else l = i = t;
    n = { baseState: r.baseState, firstBaseUpdate: l, lastBaseUpdate: i, shared: r.shared, effects: r.effects }, e.updateQueue = n;
    return;
  }
  e = n.lastBaseUpdate, e === null ? n.firstBaseUpdate = t : e.next = t, n.lastBaseUpdate = t;
}
function xl(e, t, n, r) {
  var l = e.updateQueue;
  st = !1;
  var i = l.firstBaseUpdate, o = l.lastBaseUpdate, u = l.shared.pending;
  if (u !== null) {
    l.shared.pending = null;
    var s = u, c = s.next;
    s.next = null, o === null ? i = c : o.next = c, o = s;
    var p = e.alternate;
    p !== null && (p = p.updateQueue, u = p.lastBaseUpdate, u !== o && (u === null ? p.firstBaseUpdate = c : u.next = c, p.lastBaseUpdate = s));
  }
  if (i !== null) {
    var d = l.baseState;
    o = 0, p = c = s = null, u = i;
    do {
      var m = u.lane, h = u.eventTime;
      if ((r & m) === m) {
        p !== null && (p = p.next = {
          eventTime: h,
          lane: 0,
          tag: u.tag,
          payload: u.payload,
          callback: u.callback,
          next: null
        });
        e: {
          var y = e, x = u;
          switch (m = t, h = n, x.tag) {
            case 1:
              if (y = x.payload, typeof y == "function") {
                d = y.call(h, d, m);
                break e;
              }
              d = y;
              break e;
            case 3:
              y.flags = y.flags & -65537 | 128;
            case 0:
              if (y = x.payload, m = typeof y == "function" ? y.call(h, d, m) : y, m == null) break e;
              d = W({}, d, m);
              break e;
            case 2:
              st = !0;
          }
        }
        u.callback !== null && u.lane !== 0 && (e.flags |= 64, m = l.effects, m === null ? l.effects = [u] : m.push(u));
      } else h = { eventTime: h, lane: m, tag: u.tag, payload: u.payload, callback: u.callback, next: null }, p === null ? (c = p = h, s = d) : p = p.next = h, o |= m;
      if (u = u.next, u === null) {
        if (u = l.shared.pending, u === null) break;
        m = u, u = m.next, m.next = null, l.lastBaseUpdate = m, l.shared.pending = null;
      }
    } while (!0);
    if (p === null && (s = d), l.baseState = s, l.firstBaseUpdate = c, l.lastBaseUpdate = p, t = l.shared.interleaved, t !== null) {
      l = t;
      do
        o |= l.lane, l = l.next;
      while (l !== t);
    } else i === null && (l.shared.lanes = 0);
    Qt |= o, e.lanes = o, e.memoizedState = d;
  }
}
function vs(e, t, n) {
  if (e = t.effects, t.effects = null, e !== null) for (t = 0; t < e.length; t++) {
    var r = e[t], l = r.callback;
    if (l !== null) {
      if (r.callback = null, r = n, typeof l != "function") throw Error(b(191, l));
      l.call(r);
    }
  }
}
var jr = {}, Ye = Ct(jr), fr = Ct(jr), pr = Ct(jr);
function $t(e) {
  if (e === jr) throw Error(b(174));
  return e;
}
function ea(e, t) {
  switch (F(pr, t), F(fr, e), F(Ye, jr), e = t.nodeType, e) {
    case 9:
    case 11:
      t = (t = t.documentElement) ? t.namespaceURI : Fi(null, "");
      break;
    default:
      e = e === 8 ? t.parentNode : t, t = e.namespaceURI || null, e = e.tagName, t = Fi(t, e);
  }
  U(Ye), F(Ye, t);
}
function kn() {
  U(Ye), U(fr), U(pr);
}
function Cc(e) {
  $t(pr.current);
  var t = $t(Ye.current), n = Fi(t, e.type);
  t !== n && (F(fr, e), F(Ye, n));
}
function ta(e) {
  fr.current === e && (U(Ye), U(fr));
}
var B = Ct(0);
function wl(e) {
  for (var t = e; t !== null; ) {
    if (t.tag === 13) {
      var n = t.memoizedState;
      if (n !== null && (n = n.dehydrated, n === null || n.data === "$?" || n.data === "$!")) return t;
    } else if (t.tag === 19 && t.memoizedProps.revealOrder !== void 0) {
      if (t.flags & 128) return t;
    } else if (t.child !== null) {
      t.child.return = t, t = t.child;
      continue;
    }
    if (t === e) break;
    for (; t.sibling === null; ) {
      if (t.return === null || t.return === e) return null;
      t = t.return;
    }
    t.sibling.return = t.return, t = t.sibling;
  }
  return null;
}
var pi = [];
function na() {
  for (var e = 0; e < pi.length; e++) pi[e]._workInProgressVersionPrimary = null;
  pi.length = 0;
}
var qr = lt.ReactCurrentDispatcher, mi = lt.ReactCurrentBatchConfig, Ht = 0, V = null, G = null, ee = null, kl = !1, Jn = !1, mr = 0, nm = 0;
function ie() {
  throw Error(b(321));
}
function ra(e, t) {
  if (t === null) return !1;
  for (var n = 0; n < t.length && n < e.length; n++) if (!Ve(e[n], t[n])) return !1;
  return !0;
}
function la(e, t, n, r, l, i) {
  if (Ht = i, V = t, t.memoizedState = null, t.updateQueue = null, t.lanes = 0, qr.current = e === null || e.memoizedState === null ? om : am, e = n(r, l), Jn) {
    i = 0;
    do {
      if (Jn = !1, mr = 0, 25 <= i) throw Error(b(301));
      i += 1, ee = G = null, t.updateQueue = null, qr.current = sm, e = n(r, l);
    } while (Jn);
  }
  if (qr.current = bl, t = G !== null && G.next !== null, Ht = 0, ee = G = V = null, kl = !1, t) throw Error(b(300));
  return e;
}
function ia() {
  var e = mr !== 0;
  return mr = 0, e;
}
function He() {
  var e = { memoizedState: null, baseState: null, baseQueue: null, queue: null, next: null };
  return ee === null ? V.memoizedState = ee = e : ee = ee.next = e, ee;
}
function Te() {
  if (G === null) {
    var e = V.alternate;
    e = e !== null ? e.memoizedState : null;
  } else e = G.next;
  var t = ee === null ? V.memoizedState : ee.next;
  if (t !== null) ee = t, G = e;
  else {
    if (e === null) throw Error(b(310));
    G = e, e = { memoizedState: G.memoizedState, baseState: G.baseState, baseQueue: G.baseQueue, queue: G.queue, next: null }, ee === null ? V.memoizedState = ee = e : ee = ee.next = e;
  }
  return ee;
}
function hr(e, t) {
  return typeof t == "function" ? t(e) : t;
}
function hi(e) {
  var t = Te(), n = t.queue;
  if (n === null) throw Error(b(311));
  n.lastRenderedReducer = e;
  var r = G, l = r.baseQueue, i = n.pending;
  if (i !== null) {
    if (l !== null) {
      var o = l.next;
      l.next = i.next, i.next = o;
    }
    r.baseQueue = l = i, n.pending = null;
  }
  if (l !== null) {
    i = l.next, r = r.baseState;
    var u = o = null, s = null, c = i;
    do {
      var p = c.lane;
      if ((Ht & p) === p) s !== null && (s = s.next = { lane: 0, action: c.action, hasEagerState: c.hasEagerState, eagerState: c.eagerState, next: null }), r = c.hasEagerState ? c.eagerState : e(r, c.action);
      else {
        var d = {
          lane: p,
          action: c.action,
          hasEagerState: c.hasEagerState,
          eagerState: c.eagerState,
          next: null
        };
        s === null ? (u = s = d, o = r) : s = s.next = d, V.lanes |= p, Qt |= p;
      }
      c = c.next;
    } while (c !== null && c !== i);
    s === null ? o = r : s.next = u, Ve(r, t.memoizedState) || (ge = !0), t.memoizedState = r, t.baseState = o, t.baseQueue = s, n.lastRenderedState = r;
  }
  if (e = n.interleaved, e !== null) {
    l = e;
    do
      i = l.lane, V.lanes |= i, Qt |= i, l = l.next;
    while (l !== e);
  } else l === null && (n.lanes = 0);
  return [t.memoizedState, n.dispatch];
}
function gi(e) {
  var t = Te(), n = t.queue;
  if (n === null) throw Error(b(311));
  n.lastRenderedReducer = e;
  var r = n.dispatch, l = n.pending, i = t.memoizedState;
  if (l !== null) {
    n.pending = null;
    var o = l = l.next;
    do
      i = e(i, o.action), o = o.next;
    while (o !== l);
    Ve(i, t.memoizedState) || (ge = !0), t.memoizedState = i, t.baseQueue === null && (t.baseState = i), n.lastRenderedState = i;
  }
  return [i, r];
}
function _c() {
}
function zc(e, t) {
  var n = V, r = Te(), l = t(), i = !Ve(r.memoizedState, l);
  if (i && (r.memoizedState = l, ge = !0), r = r.queue, oa(Tc.bind(null, n, r, e), [e]), r.getSnapshot !== t || i || ee !== null && ee.memoizedState.tag & 1) {
    if (n.flags |= 2048, gr(9, Lc.bind(null, n, r, l, t), void 0, null), te === null) throw Error(b(349));
    Ht & 30 || Pc(n, t, l);
  }
  return l;
}
function Pc(e, t, n) {
  e.flags |= 16384, e = { getSnapshot: t, value: n }, t = V.updateQueue, t === null ? (t = { lastEffect: null, stores: null }, V.updateQueue = t, t.stores = [e]) : (n = t.stores, n === null ? t.stores = [e] : n.push(e));
}
function Lc(e, t, n, r) {
  t.value = n, t.getSnapshot = r, Rc(t) && Mc(e);
}
function Tc(e, t, n) {
  return n(function() {
    Rc(t) && Mc(e);
  });
}
function Rc(e) {
  var t = e.getSnapshot;
  e = e.value;
  try {
    var n = t();
    return !Ve(e, n);
  } catch {
    return !0;
  }
}
function Mc(e) {
  var t = nt(e, 1);
  t !== null && Be(t, e, 1, -1);
}
function ys(e) {
  var t = He();
  return typeof e == "function" && (e = e()), t.memoizedState = t.baseState = e, e = { pending: null, interleaved: null, lanes: 0, dispatch: null, lastRenderedReducer: hr, lastRenderedState: e }, t.queue = e, e = e.dispatch = im.bind(null, V, e), [t.memoizedState, e];
}
function gr(e, t, n, r) {
  return e = { tag: e, create: t, destroy: n, deps: r, next: null }, t = V.updateQueue, t === null ? (t = { lastEffect: null, stores: null }, V.updateQueue = t, t.lastEffect = e.next = e) : (n = t.lastEffect, n === null ? t.lastEffect = e.next = e : (r = n.next, n.next = e, e.next = r, t.lastEffect = e)), e;
}
function Oc() {
  return Te().memoizedState;
}
function Zr(e, t, n, r) {
  var l = He();
  V.flags |= e, l.memoizedState = gr(1 | t, n, void 0, r === void 0 ? null : r);
}
function Dl(e, t, n, r) {
  var l = Te();
  r = r === void 0 ? null : r;
  var i = void 0;
  if (G !== null) {
    var o = G.memoizedState;
    if (i = o.destroy, r !== null && ra(r, o.deps)) {
      l.memoizedState = gr(t, n, i, r);
      return;
    }
  }
  V.flags |= e, l.memoizedState = gr(1 | t, n, i, r);
}
function xs(e, t) {
  return Zr(8390656, 8, e, t);
}
function oa(e, t) {
  return Dl(2048, 8, e, t);
}
function Dc(e, t) {
  return Dl(4, 2, e, t);
}
function Ic(e, t) {
  return Dl(4, 4, e, t);
}
function Fc(e, t) {
  if (typeof t == "function") return e = e(), t(e), function() {
    t(null);
  };
  if (t != null) return e = e(), t.current = e, function() {
    t.current = null;
  };
}
function $c(e, t, n) {
  return n = n != null ? n.concat([e]) : null, Dl(4, 4, Fc.bind(null, t, e), n);
}
function aa() {
}
function Uc(e, t) {
  var n = Te();
  t = t === void 0 ? null : t;
  var r = n.memoizedState;
  return r !== null && t !== null && ra(t, r[1]) ? r[0] : (n.memoizedState = [e, t], e);
}
function Ac(e, t) {
  var n = Te();
  t = t === void 0 ? null : t;
  var r = n.memoizedState;
  return r !== null && t !== null && ra(t, r[1]) ? r[0] : (e = e(), n.memoizedState = [e, t], e);
}
function Bc(e, t, n) {
  return Ht & 21 ? (Ve(n, t) || (n = Ku(), V.lanes |= n, Qt |= n, e.baseState = !0), t) : (e.baseState && (e.baseState = !1, ge = !0), e.memoizedState = n);
}
function rm(e, t) {
  var n = I;
  I = n !== 0 && 4 > n ? n : 4, e(!0);
  var r = mi.transition;
  mi.transition = {};
  try {
    e(!1), t();
  } finally {
    I = n, mi.transition = r;
  }
}
function Vc() {
  return Te().memoizedState;
}
function lm(e, t, n) {
  var r = kt(e);
  if (n = { lane: r, action: n, hasEagerState: !1, eagerState: null, next: null }, Wc(e)) Hc(t, n);
  else if (n = Nc(e, t, n, r), n !== null) {
    var l = de();
    Be(n, e, r, l), Qc(n, t, r);
  }
}
function im(e, t, n) {
  var r = kt(e), l = { lane: r, action: n, hasEagerState: !1, eagerState: null, next: null };
  if (Wc(e)) Hc(t, l);
  else {
    var i = e.alternate;
    if (e.lanes === 0 && (i === null || i.lanes === 0) && (i = t.lastRenderedReducer, i !== null)) try {
      var o = t.lastRenderedState, u = i(o, n);
      if (l.hasEagerState = !0, l.eagerState = u, Ve(u, o)) {
        var s = t.interleaved;
        s === null ? (l.next = l, qo(t)) : (l.next = s.next, s.next = l), t.interleaved = l;
        return;
      }
    } catch {
    } finally {
    }
    n = Nc(e, t, l, r), n !== null && (l = de(), Be(n, e, r, l), Qc(n, t, r));
  }
}
function Wc(e) {
  var t = e.alternate;
  return e === V || t !== null && t === V;
}
function Hc(e, t) {
  Jn = kl = !0;
  var n = e.pending;
  n === null ? t.next = t : (t.next = n.next, n.next = t), e.pending = t;
}
function Qc(e, t, n) {
  if (n & 4194240) {
    var r = t.lanes;
    r &= e.pendingLanes, n |= r, t.lanes = n, Fo(e, n);
  }
}
var bl = { readContext: Le, useCallback: ie, useContext: ie, useEffect: ie, useImperativeHandle: ie, useInsertionEffect: ie, useLayoutEffect: ie, useMemo: ie, useReducer: ie, useRef: ie, useState: ie, useDebugValue: ie, useDeferredValue: ie, useTransition: ie, useMutableSource: ie, useSyncExternalStore: ie, useId: ie, unstable_isNewReconciler: !1 }, om = { readContext: Le, useCallback: function(e, t) {
  return He().memoizedState = [e, t === void 0 ? null : t], e;
}, useContext: Le, useEffect: xs, useImperativeHandle: function(e, t, n) {
  return n = n != null ? n.concat([e]) : null, Zr(
    4194308,
    4,
    Fc.bind(null, t, e),
    n
  );
}, useLayoutEffect: function(e, t) {
  return Zr(4194308, 4, e, t);
}, useInsertionEffect: function(e, t) {
  return Zr(4, 2, e, t);
}, useMemo: function(e, t) {
  var n = He();
  return t = t === void 0 ? null : t, e = e(), n.memoizedState = [e, t], e;
}, useReducer: function(e, t, n) {
  var r = He();
  return t = n !== void 0 ? n(t) : t, r.memoizedState = r.baseState = t, e = { pending: null, interleaved: null, lanes: 0, dispatch: null, lastRenderedReducer: e, lastRenderedState: t }, r.queue = e, e = e.dispatch = lm.bind(null, V, e), [r.memoizedState, e];
}, useRef: function(e) {
  var t = He();
  return e = { current: e }, t.memoizedState = e;
}, useState: ys, useDebugValue: aa, useDeferredValue: function(e) {
  return He().memoizedState = e;
}, useTransition: function() {
  var e = ys(!1), t = e[0];
  return e = rm.bind(null, e[1]), He().memoizedState = e, [t, e];
}, useMutableSource: function() {
}, useSyncExternalStore: function(e, t, n) {
  var r = V, l = He();
  if (A) {
    if (n === void 0) throw Error(b(407));
    n = n();
  } else {
    if (n = t(), te === null) throw Error(b(349));
    Ht & 30 || Pc(r, t, n);
  }
  l.memoizedState = n;
  var i = { value: n, getSnapshot: t };
  return l.queue = i, xs(Tc.bind(
    null,
    r,
    i,
    e
  ), [e]), r.flags |= 2048, gr(9, Lc.bind(null, r, i, n, t), void 0, null), n;
}, useId: function() {
  var e = He(), t = te.identifierPrefix;
  if (A) {
    var n = qe, r = Ge;
    n = (r & ~(1 << 32 - Ae(r) - 1)).toString(32) + n, t = ":" + t + "R" + n, n = mr++, 0 < n && (t += "H" + n.toString(32)), t += ":";
  } else n = nm++, t = ":" + t + "r" + n.toString(32) + ":";
  return e.memoizedState = t;
}, unstable_isNewReconciler: !1 }, am = {
  readContext: Le,
  useCallback: Uc,
  useContext: Le,
  useEffect: oa,
  useImperativeHandle: $c,
  useInsertionEffect: Dc,
  useLayoutEffect: Ic,
  useMemo: Ac,
  useReducer: hi,
  useRef: Oc,
  useState: function() {
    return hi(hr);
  },
  useDebugValue: aa,
  useDeferredValue: function(e) {
    var t = Te();
    return Bc(t, G.memoizedState, e);
  },
  useTransition: function() {
    var e = hi(hr)[0], t = Te().memoizedState;
    return [e, t];
  },
  useMutableSource: _c,
  useSyncExternalStore: zc,
  useId: Vc,
  unstable_isNewReconciler: !1
}, sm = { readContext: Le, useCallback: Uc, useContext: Le, useEffect: oa, useImperativeHandle: $c, useInsertionEffect: Dc, useLayoutEffect: Ic, useMemo: Ac, useReducer: gi, useRef: Oc, useState: function() {
  return gi(hr);
}, useDebugValue: aa, useDeferredValue: function(e) {
  var t = Te();
  return G === null ? t.memoizedState = e : Bc(t, G.memoizedState, e);
}, useTransition: function() {
  var e = gi(hr)[0], t = Te().memoizedState;
  return [e, t];
}, useMutableSource: _c, useSyncExternalStore: zc, useId: Vc, unstable_isNewReconciler: !1 };
function Ie(e, t) {
  if (e && e.defaultProps) {
    t = W({}, t), e = e.defaultProps;
    for (var n in e) t[n] === void 0 && (t[n] = e[n]);
    return t;
  }
  return t;
}
function io(e, t, n, r) {
  t = e.memoizedState, n = n(r, t), n = n == null ? t : W({}, t, n), e.memoizedState = n, e.lanes === 0 && (e.updateQueue.baseState = n);
}
var Il = { isMounted: function(e) {
  return (e = e._reactInternals) ? Xt(e) === e : !1;
}, enqueueSetState: function(e, t, n) {
  e = e._reactInternals;
  var r = de(), l = kt(e), i = Ze(r, l);
  i.payload = t, n != null && (i.callback = n), t = xt(e, i, l), t !== null && (Be(t, e, l, r), Gr(t, e, l));
}, enqueueReplaceState: function(e, t, n) {
  e = e._reactInternals;
  var r = de(), l = kt(e), i = Ze(r, l);
  i.tag = 1, i.payload = t, n != null && (i.callback = n), t = xt(e, i, l), t !== null && (Be(t, e, l, r), Gr(t, e, l));
}, enqueueForceUpdate: function(e, t) {
  e = e._reactInternals;
  var n = de(), r = kt(e), l = Ze(n, r);
  l.tag = 2, t != null && (l.callback = t), t = xt(e, l, r), t !== null && (Be(t, e, r, n), Gr(t, e, r));
} };
function ws(e, t, n, r, l, i, o) {
  return e = e.stateNode, typeof e.shouldComponentUpdate == "function" ? e.shouldComponentUpdate(r, i, o) : t.prototype && t.prototype.isPureReactComponent ? !sr(n, r) || !sr(l, i) : !0;
}
function Kc(e, t, n) {
  var r = !1, l = Nt, i = t.contextType;
  return typeof i == "object" && i !== null ? i = Le(i) : (l = ye(t) ? Vt : ue.current, r = t.contextTypes, i = (r = r != null) ? yn(e, l) : Nt), t = new t(n, i), e.memoizedState = t.state !== null && t.state !== void 0 ? t.state : null, t.updater = Il, e.stateNode = t, t._reactInternals = e, r && (e = e.stateNode, e.__reactInternalMemoizedUnmaskedChildContext = l, e.__reactInternalMemoizedMaskedChildContext = i), t;
}
function ks(e, t, n, r) {
  e = t.state, typeof t.componentWillReceiveProps == "function" && t.componentWillReceiveProps(n, r), typeof t.UNSAFE_componentWillReceiveProps == "function" && t.UNSAFE_componentWillReceiveProps(n, r), t.state !== e && Il.enqueueReplaceState(t, t.state, null);
}
function oo(e, t, n, r) {
  var l = e.stateNode;
  l.props = n, l.state = e.memoizedState, l.refs = {}, Zo(e);
  var i = t.contextType;
  typeof i == "object" && i !== null ? l.context = Le(i) : (i = ye(t) ? Vt : ue.current, l.context = yn(e, i)), l.state = e.memoizedState, i = t.getDerivedStateFromProps, typeof i == "function" && (io(e, t, i, n), l.state = e.memoizedState), typeof t.getDerivedStateFromProps == "function" || typeof l.getSnapshotBeforeUpdate == "function" || typeof l.UNSAFE_componentWillMount != "function" && typeof l.componentWillMount != "function" || (t = l.state, typeof l.componentWillMount == "function" && l.componentWillMount(), typeof l.UNSAFE_componentWillMount == "function" && l.UNSAFE_componentWillMount(), t !== l.state && Il.enqueueReplaceState(l, l.state, null), xl(e, n, l, r), l.state = e.memoizedState), typeof l.componentDidMount == "function" && (e.flags |= 4194308);
}
function bn(e, t) {
  try {
    var n = "", r = t;
    do
      n += Df(r), r = r.return;
    while (r);
    var l = n;
  } catch (i) {
    l = `
Error generating stack: ` + i.message + `
` + i.stack;
  }
  return { value: e, source: t, stack: l, digest: null };
}
function vi(e, t, n) {
  return { value: e, source: null, stack: n ?? null, digest: t ?? null };
}
function ao(e, t) {
  try {
    console.error(t.value);
  } catch (n) {
    setTimeout(function() {
      throw n;
    });
  }
}
var um = typeof WeakMap == "function" ? WeakMap : Map;
function Yc(e, t, n) {
  n = Ze(-1, n), n.tag = 3, n.payload = { element: null };
  var r = t.value;
  return n.callback = function() {
    Sl || (Sl = !0, yo = r), ao(e, t);
  }, n;
}
function Xc(e, t, n) {
  n = Ze(-1, n), n.tag = 3;
  var r = e.type.getDerivedStateFromError;
  if (typeof r == "function") {
    var l = t.value;
    n.payload = function() {
      return r(l);
    }, n.callback = function() {
      ao(e, t);
    };
  }
  var i = e.stateNode;
  return i !== null && typeof i.componentDidCatch == "function" && (n.callback = function() {
    ao(e, t), typeof r != "function" && (wt === null ? wt = /* @__PURE__ */ new Set([this]) : wt.add(this));
    var o = t.stack;
    this.componentDidCatch(t.value, { componentStack: o !== null ? o : "" });
  }), n;
}
function bs(e, t, n) {
  var r = e.pingCache;
  if (r === null) {
    r = e.pingCache = new um();
    var l = /* @__PURE__ */ new Set();
    r.set(t, l);
  } else l = r.get(t), l === void 0 && (l = /* @__PURE__ */ new Set(), r.set(t, l));
  l.has(n) || (l.add(n), e = jm.bind(null, e, t, n), t.then(e, e));
}
function js(e) {
  do {
    var t;
    if ((t = e.tag === 13) && (t = e.memoizedState, t = t !== null ? t.dehydrated !== null : !0), t) return e;
    e = e.return;
  } while (e !== null);
  return null;
}
function Ss(e, t, n, r, l) {
  return e.mode & 1 ? (e.flags |= 65536, e.lanes = l, e) : (e === t ? e.flags |= 65536 : (e.flags |= 128, n.flags |= 131072, n.flags &= -52805, n.tag === 1 && (n.alternate === null ? n.tag = 17 : (t = Ze(-1, 1), t.tag = 2, xt(n, t, 1))), n.lanes |= 1), e);
}
var cm = lt.ReactCurrentOwner, ge = !1;
function ce(e, t, n, r) {
  t.child = e === null ? Sc(t, null, n, r) : wn(t, e.child, n, r);
}
function Ns(e, t, n, r, l) {
  n = n.render;
  var i = t.ref;
  return hn(t, l), r = la(e, t, n, r, i, l), n = ia(), e !== null && !ge ? (t.updateQueue = e.updateQueue, t.flags &= -2053, e.lanes &= ~l, rt(e, t, l)) : (A && n && Qo(t), t.flags |= 1, ce(e, t, r, l), t.child);
}
function Es(e, t, n, r, l) {
  if (e === null) {
    var i = n.type;
    return typeof i == "function" && !ha(i) && i.defaultProps === void 0 && n.compare === null && n.defaultProps === void 0 ? (t.tag = 15, t.type = i, Jc(e, t, i, r, l)) : (e = rl(n.type, null, r, t, t.mode, l), e.ref = t.ref, e.return = t, t.child = e);
  }
  if (i = e.child, !(e.lanes & l)) {
    var o = i.memoizedProps;
    if (n = n.compare, n = n !== null ? n : sr, n(o, r) && e.ref === t.ref) return rt(e, t, l);
  }
  return t.flags |= 1, e = bt(i, r), e.ref = t.ref, e.return = t, t.child = e;
}
function Jc(e, t, n, r, l) {
  if (e !== null) {
    var i = e.memoizedProps;
    if (sr(i, r) && e.ref === t.ref) if (ge = !1, t.pendingProps = r = i, (e.lanes & l) !== 0) e.flags & 131072 && (ge = !0);
    else return t.lanes = e.lanes, rt(e, t, l);
  }
  return so(e, t, n, r, l);
}
function Gc(e, t, n) {
  var r = t.pendingProps, l = r.children, i = e !== null ? e.memoizedState : null;
  if (r.mode === "hidden") if (!(t.mode & 1)) t.memoizedState = { baseLanes: 0, cachePool: null, transitions: null }, F(cn, ke), ke |= n;
  else {
    if (!(n & 1073741824)) return e = i !== null ? i.baseLanes | n : n, t.lanes = t.childLanes = 1073741824, t.memoizedState = { baseLanes: e, cachePool: null, transitions: null }, t.updateQueue = null, F(cn, ke), ke |= e, null;
    t.memoizedState = { baseLanes: 0, cachePool: null, transitions: null }, r = i !== null ? i.baseLanes : n, F(cn, ke), ke |= r;
  }
  else i !== null ? (r = i.baseLanes | n, t.memoizedState = null) : r = n, F(cn, ke), ke |= r;
  return ce(e, t, l, n), t.child;
}
function qc(e, t) {
  var n = t.ref;
  (e === null && n !== null || e !== null && e.ref !== n) && (t.flags |= 512, t.flags |= 2097152);
}
function so(e, t, n, r, l) {
  var i = ye(n) ? Vt : ue.current;
  return i = yn(t, i), hn(t, l), n = la(e, t, n, r, i, l), r = ia(), e !== null && !ge ? (t.updateQueue = e.updateQueue, t.flags &= -2053, e.lanes &= ~l, rt(e, t, l)) : (A && r && Qo(t), t.flags |= 1, ce(e, t, n, l), t.child);
}
function Cs(e, t, n, r, l) {
  if (ye(n)) {
    var i = !0;
    ml(t);
  } else i = !1;
  if (hn(t, l), t.stateNode === null) el(e, t), Kc(t, n, r), oo(t, n, r, l), r = !0;
  else if (e === null) {
    var o = t.stateNode, u = t.memoizedProps;
    o.props = u;
    var s = o.context, c = n.contextType;
    typeof c == "object" && c !== null ? c = Le(c) : (c = ye(n) ? Vt : ue.current, c = yn(t, c));
    var p = n.getDerivedStateFromProps, d = typeof p == "function" || typeof o.getSnapshotBeforeUpdate == "function";
    d || typeof o.UNSAFE_componentWillReceiveProps != "function" && typeof o.componentWillReceiveProps != "function" || (u !== r || s !== c) && ks(t, o, r, c), st = !1;
    var m = t.memoizedState;
    o.state = m, xl(t, r, o, l), s = t.memoizedState, u !== r || m !== s || ve.current || st ? (typeof p == "function" && (io(t, n, p, r), s = t.memoizedState), (u = st || ws(t, n, u, r, m, s, c)) ? (d || typeof o.UNSAFE_componentWillMount != "function" && typeof o.componentWillMount != "function" || (typeof o.componentWillMount == "function" && o.componentWillMount(), typeof o.UNSAFE_componentWillMount == "function" && o.UNSAFE_componentWillMount()), typeof o.componentDidMount == "function" && (t.flags |= 4194308)) : (typeof o.componentDidMount == "function" && (t.flags |= 4194308), t.memoizedProps = r, t.memoizedState = s), o.props = r, o.state = s, o.context = c, r = u) : (typeof o.componentDidMount == "function" && (t.flags |= 4194308), r = !1);
  } else {
    o = t.stateNode, Ec(e, t), u = t.memoizedProps, c = t.type === t.elementType ? u : Ie(t.type, u), o.props = c, d = t.pendingProps, m = o.context, s = n.contextType, typeof s == "object" && s !== null ? s = Le(s) : (s = ye(n) ? Vt : ue.current, s = yn(t, s));
    var h = n.getDerivedStateFromProps;
    (p = typeof h == "function" || typeof o.getSnapshotBeforeUpdate == "function") || typeof o.UNSAFE_componentWillReceiveProps != "function" && typeof o.componentWillReceiveProps != "function" || (u !== d || m !== s) && ks(t, o, r, s), st = !1, m = t.memoizedState, o.state = m, xl(t, r, o, l);
    var y = t.memoizedState;
    u !== d || m !== y || ve.current || st ? (typeof h == "function" && (io(t, n, h, r), y = t.memoizedState), (c = st || ws(t, n, c, r, m, y, s) || !1) ? (p || typeof o.UNSAFE_componentWillUpdate != "function" && typeof o.componentWillUpdate != "function" || (typeof o.componentWillUpdate == "function" && o.componentWillUpdate(r, y, s), typeof o.UNSAFE_componentWillUpdate == "function" && o.UNSAFE_componentWillUpdate(r, y, s)), typeof o.componentDidUpdate == "function" && (t.flags |= 4), typeof o.getSnapshotBeforeUpdate == "function" && (t.flags |= 1024)) : (typeof o.componentDidUpdate != "function" || u === e.memoizedProps && m === e.memoizedState || (t.flags |= 4), typeof o.getSnapshotBeforeUpdate != "function" || u === e.memoizedProps && m === e.memoizedState || (t.flags |= 1024), t.memoizedProps = r, t.memoizedState = y), o.props = r, o.state = y, o.context = s, r = c) : (typeof o.componentDidUpdate != "function" || u === e.memoizedProps && m === e.memoizedState || (t.flags |= 4), typeof o.getSnapshotBeforeUpdate != "function" || u === e.memoizedProps && m === e.memoizedState || (t.flags |= 1024), r = !1);
  }
  return uo(e, t, n, r, i, l);
}
function uo(e, t, n, r, l, i) {
  qc(e, t);
  var o = (t.flags & 128) !== 0;
  if (!r && !o) return l && fs(t, n, !1), rt(e, t, i);
  r = t.stateNode, cm.current = t;
  var u = o && typeof n.getDerivedStateFromError != "function" ? null : r.render();
  return t.flags |= 1, e !== null && o ? (t.child = wn(t, e.child, null, i), t.child = wn(t, null, u, i)) : ce(e, t, u, i), t.memoizedState = r.state, l && fs(t, n, !0), t.child;
}
function Zc(e) {
  var t = e.stateNode;
  t.pendingContext ? ds(e, t.pendingContext, t.pendingContext !== t.context) : t.context && ds(e, t.context, !1), ea(e, t.containerInfo);
}
function _s(e, t, n, r, l) {
  return xn(), Yo(l), t.flags |= 256, ce(e, t, n, r), t.child;
}
var co = { dehydrated: null, treeContext: null, retryLane: 0 };
function fo(e) {
  return { baseLanes: e, cachePool: null, transitions: null };
}
function ed(e, t, n) {
  var r = t.pendingProps, l = B.current, i = !1, o = (t.flags & 128) !== 0, u;
  if ((u = o) || (u = e !== null && e.memoizedState === null ? !1 : (l & 2) !== 0), u ? (i = !0, t.flags &= -129) : (e === null || e.memoizedState !== null) && (l |= 1), F(B, l & 1), e === null)
    return ro(t), e = t.memoizedState, e !== null && (e = e.dehydrated, e !== null) ? (t.mode & 1 ? e.data === "$!" ? t.lanes = 8 : t.lanes = 1073741824 : t.lanes = 1, null) : (o = r.children, e = r.fallback, i ? (r = t.mode, i = t.child, o = { mode: "hidden", children: o }, !(r & 1) && i !== null ? (i.childLanes = 0, i.pendingProps = o) : i = Ul(o, r, 0, null), e = At(e, r, n, null), i.return = t, e.return = t, i.sibling = e, t.child = i, t.child.memoizedState = fo(n), t.memoizedState = co, e) : sa(t, o));
  if (l = e.memoizedState, l !== null && (u = l.dehydrated, u !== null)) return dm(e, t, o, r, u, l, n);
  if (i) {
    i = r.fallback, o = t.mode, l = e.child, u = l.sibling;
    var s = { mode: "hidden", children: r.children };
    return !(o & 1) && t.child !== l ? (r = t.child, r.childLanes = 0, r.pendingProps = s, t.deletions = null) : (r = bt(l, s), r.subtreeFlags = l.subtreeFlags & 14680064), u !== null ? i = bt(u, i) : (i = At(i, o, n, null), i.flags |= 2), i.return = t, r.return = t, r.sibling = i, t.child = r, r = i, i = t.child, o = e.child.memoizedState, o = o === null ? fo(n) : { baseLanes: o.baseLanes | n, cachePool: null, transitions: o.transitions }, i.memoizedState = o, i.childLanes = e.childLanes & ~n, t.memoizedState = co, r;
  }
  return i = e.child, e = i.sibling, r = bt(i, { mode: "visible", children: r.children }), !(t.mode & 1) && (r.lanes = n), r.return = t, r.sibling = null, e !== null && (n = t.deletions, n === null ? (t.deletions = [e], t.flags |= 16) : n.push(e)), t.child = r, t.memoizedState = null, r;
}
function sa(e, t) {
  return t = Ul({ mode: "visible", children: t }, e.mode, 0, null), t.return = e, e.child = t;
}
function Ar(e, t, n, r) {
  return r !== null && Yo(r), wn(t, e.child, null, n), e = sa(t, t.pendingProps.children), e.flags |= 2, t.memoizedState = null, e;
}
function dm(e, t, n, r, l, i, o) {
  if (n)
    return t.flags & 256 ? (t.flags &= -257, r = vi(Error(b(422))), Ar(e, t, o, r)) : t.memoizedState !== null ? (t.child = e.child, t.flags |= 128, null) : (i = r.fallback, l = t.mode, r = Ul({ mode: "visible", children: r.children }, l, 0, null), i = At(i, l, o, null), i.flags |= 2, r.return = t, i.return = t, r.sibling = i, t.child = r, t.mode & 1 && wn(t, e.child, null, o), t.child.memoizedState = fo(o), t.memoizedState = co, i);
  if (!(t.mode & 1)) return Ar(e, t, o, null);
  if (l.data === "$!") {
    if (r = l.nextSibling && l.nextSibling.dataset, r) var u = r.dgst;
    return r = u, i = Error(b(419)), r = vi(i, r, void 0), Ar(e, t, o, r);
  }
  if (u = (o & e.childLanes) !== 0, ge || u) {
    if (r = te, r !== null) {
      switch (o & -o) {
        case 4:
          l = 2;
          break;
        case 16:
          l = 8;
          break;
        case 64:
        case 128:
        case 256:
        case 512:
        case 1024:
        case 2048:
        case 4096:
        case 8192:
        case 16384:
        case 32768:
        case 65536:
        case 131072:
        case 262144:
        case 524288:
        case 1048576:
        case 2097152:
        case 4194304:
        case 8388608:
        case 16777216:
        case 33554432:
        case 67108864:
          l = 32;
          break;
        case 536870912:
          l = 268435456;
          break;
        default:
          l = 0;
      }
      l = l & (r.suspendedLanes | o) ? 0 : l, l !== 0 && l !== i.retryLane && (i.retryLane = l, nt(e, l), Be(r, e, l, -1));
    }
    return ma(), r = vi(Error(b(421))), Ar(e, t, o, r);
  }
  return l.data === "$?" ? (t.flags |= 128, t.child = e.child, t = Sm.bind(null, e), l._reactRetry = t, null) : (e = i.treeContext, be = yt(l.nextSibling), je = t, A = !0, $e = null, e !== null && (Ce[_e++] = Ge, Ce[_e++] = qe, Ce[_e++] = Wt, Ge = e.id, qe = e.overflow, Wt = t), t = sa(t, r.children), t.flags |= 4096, t);
}
function zs(e, t, n) {
  e.lanes |= t;
  var r = e.alternate;
  r !== null && (r.lanes |= t), lo(e.return, t, n);
}
function yi(e, t, n, r, l) {
  var i = e.memoizedState;
  i === null ? e.memoizedState = { isBackwards: t, rendering: null, renderingStartTime: 0, last: r, tail: n, tailMode: l } : (i.isBackwards = t, i.rendering = null, i.renderingStartTime = 0, i.last = r, i.tail = n, i.tailMode = l);
}
function td(e, t, n) {
  var r = t.pendingProps, l = r.revealOrder, i = r.tail;
  if (ce(e, t, r.children, n), r = B.current, r & 2) r = r & 1 | 2, t.flags |= 128;
  else {
    if (e !== null && e.flags & 128) e: for (e = t.child; e !== null; ) {
      if (e.tag === 13) e.memoizedState !== null && zs(e, n, t);
      else if (e.tag === 19) zs(e, n, t);
      else if (e.child !== null) {
        e.child.return = e, e = e.child;
        continue;
      }
      if (e === t) break e;
      for (; e.sibling === null; ) {
        if (e.return === null || e.return === t) break e;
        e = e.return;
      }
      e.sibling.return = e.return, e = e.sibling;
    }
    r &= 1;
  }
  if (F(B, r), !(t.mode & 1)) t.memoizedState = null;
  else switch (l) {
    case "forwards":
      for (n = t.child, l = null; n !== null; ) e = n.alternate, e !== null && wl(e) === null && (l = n), n = n.sibling;
      n = l, n === null ? (l = t.child, t.child = null) : (l = n.sibling, n.sibling = null), yi(t, !1, l, n, i);
      break;
    case "backwards":
      for (n = null, l = t.child, t.child = null; l !== null; ) {
        if (e = l.alternate, e !== null && wl(e) === null) {
          t.child = l;
          break;
        }
        e = l.sibling, l.sibling = n, n = l, l = e;
      }
      yi(t, !0, n, null, i);
      break;
    case "together":
      yi(t, !1, null, null, void 0);
      break;
    default:
      t.memoizedState = null;
  }
  return t.child;
}
function el(e, t) {
  !(t.mode & 1) && e !== null && (e.alternate = null, t.alternate = null, t.flags |= 2);
}
function rt(e, t, n) {
  if (e !== null && (t.dependencies = e.dependencies), Qt |= t.lanes, !(n & t.childLanes)) return null;
  if (e !== null && t.child !== e.child) throw Error(b(153));
  if (t.child !== null) {
    for (e = t.child, n = bt(e, e.pendingProps), t.child = n, n.return = t; e.sibling !== null; ) e = e.sibling, n = n.sibling = bt(e, e.pendingProps), n.return = t;
    n.sibling = null;
  }
  return t.child;
}
function fm(e, t, n) {
  switch (t.tag) {
    case 3:
      Zc(t), xn();
      break;
    case 5:
      Cc(t);
      break;
    case 1:
      ye(t.type) && ml(t);
      break;
    case 4:
      ea(t, t.stateNode.containerInfo);
      break;
    case 10:
      var r = t.type._context, l = t.memoizedProps.value;
      F(vl, r._currentValue), r._currentValue = l;
      break;
    case 13:
      if (r = t.memoizedState, r !== null)
        return r.dehydrated !== null ? (F(B, B.current & 1), t.flags |= 128, null) : n & t.child.childLanes ? ed(e, t, n) : (F(B, B.current & 1), e = rt(e, t, n), e !== null ? e.sibling : null);
      F(B, B.current & 1);
      break;
    case 19:
      if (r = (n & t.childLanes) !== 0, e.flags & 128) {
        if (r) return td(e, t, n);
        t.flags |= 128;
      }
      if (l = t.memoizedState, l !== null && (l.rendering = null, l.tail = null, l.lastEffect = null), F(B, B.current), r) break;
      return null;
    case 22:
    case 23:
      return t.lanes = 0, Gc(e, t, n);
  }
  return rt(e, t, n);
}
var nd, po, rd, ld;
nd = function(e, t) {
  for (var n = t.child; n !== null; ) {
    if (n.tag === 5 || n.tag === 6) e.appendChild(n.stateNode);
    else if (n.tag !== 4 && n.child !== null) {
      n.child.return = n, n = n.child;
      continue;
    }
    if (n === t) break;
    for (; n.sibling === null; ) {
      if (n.return === null || n.return === t) return;
      n = n.return;
    }
    n.sibling.return = n.return, n = n.sibling;
  }
};
po = function() {
};
rd = function(e, t, n, r) {
  var l = e.memoizedProps;
  if (l !== r) {
    e = t.stateNode, $t(Ye.current);
    var i = null;
    switch (n) {
      case "input":
        l = Mi(e, l), r = Mi(e, r), i = [];
        break;
      case "select":
        l = W({}, l, { value: void 0 }), r = W({}, r, { value: void 0 }), i = [];
        break;
      case "textarea":
        l = Ii(e, l), r = Ii(e, r), i = [];
        break;
      default:
        typeof l.onClick != "function" && typeof r.onClick == "function" && (e.onclick = fl);
    }
    $i(n, r);
    var o;
    n = null;
    for (c in l) if (!r.hasOwnProperty(c) && l.hasOwnProperty(c) && l[c] != null) if (c === "style") {
      var u = l[c];
      for (o in u) u.hasOwnProperty(o) && (n || (n = {}), n[o] = "");
    } else c !== "dangerouslySetInnerHTML" && c !== "children" && c !== "suppressContentEditableWarning" && c !== "suppressHydrationWarning" && c !== "autoFocus" && (tr.hasOwnProperty(c) ? i || (i = []) : (i = i || []).push(c, null));
    for (c in r) {
      var s = r[c];
      if (u = l != null ? l[c] : void 0, r.hasOwnProperty(c) && s !== u && (s != null || u != null)) if (c === "style") if (u) {
        for (o in u) !u.hasOwnProperty(o) || s && s.hasOwnProperty(o) || (n || (n = {}), n[o] = "");
        for (o in s) s.hasOwnProperty(o) && u[o] !== s[o] && (n || (n = {}), n[o] = s[o]);
      } else n || (i || (i = []), i.push(
        c,
        n
      )), n = s;
      else c === "dangerouslySetInnerHTML" ? (s = s ? s.__html : void 0, u = u ? u.__html : void 0, s != null && u !== s && (i = i || []).push(c, s)) : c === "children" ? typeof s != "string" && typeof s != "number" || (i = i || []).push(c, "" + s) : c !== "suppressContentEditableWarning" && c !== "suppressHydrationWarning" && (tr.hasOwnProperty(c) ? (s != null && c === "onScroll" && $("scroll", e), i || u === s || (i = [])) : (i = i || []).push(c, s));
    }
    n && (i = i || []).push("style", n);
    var c = i;
    (t.updateQueue = c) && (t.flags |= 4);
  }
};
ld = function(e, t, n, r) {
  n !== r && (t.flags |= 4);
};
function Fn(e, t) {
  if (!A) switch (e.tailMode) {
    case "hidden":
      t = e.tail;
      for (var n = null; t !== null; ) t.alternate !== null && (n = t), t = t.sibling;
      n === null ? e.tail = null : n.sibling = null;
      break;
    case "collapsed":
      n = e.tail;
      for (var r = null; n !== null; ) n.alternate !== null && (r = n), n = n.sibling;
      r === null ? t || e.tail === null ? e.tail = null : e.tail.sibling = null : r.sibling = null;
  }
}
function oe(e) {
  var t = e.alternate !== null && e.alternate.child === e.child, n = 0, r = 0;
  if (t) for (var l = e.child; l !== null; ) n |= l.lanes | l.childLanes, r |= l.subtreeFlags & 14680064, r |= l.flags & 14680064, l.return = e, l = l.sibling;
  else for (l = e.child; l !== null; ) n |= l.lanes | l.childLanes, r |= l.subtreeFlags, r |= l.flags, l.return = e, l = l.sibling;
  return e.subtreeFlags |= r, e.childLanes = n, t;
}
function pm(e, t, n) {
  var r = t.pendingProps;
  switch (Ko(t), t.tag) {
    case 2:
    case 16:
    case 15:
    case 0:
    case 11:
    case 7:
    case 8:
    case 12:
    case 9:
    case 14:
      return oe(t), null;
    case 1:
      return ye(t.type) && pl(), oe(t), null;
    case 3:
      return r = t.stateNode, kn(), U(ve), U(ue), na(), r.pendingContext && (r.context = r.pendingContext, r.pendingContext = null), (e === null || e.child === null) && ($r(t) ? t.flags |= 4 : e === null || e.memoizedState.isDehydrated && !(t.flags & 256) || (t.flags |= 1024, $e !== null && (ko($e), $e = null))), po(e, t), oe(t), null;
    case 5:
      ta(t);
      var l = $t(pr.current);
      if (n = t.type, e !== null && t.stateNode != null) rd(e, t, n, r, l), e.ref !== t.ref && (t.flags |= 512, t.flags |= 2097152);
      else {
        if (!r) {
          if (t.stateNode === null) throw Error(b(166));
          return oe(t), null;
        }
        if (e = $t(Ye.current), $r(t)) {
          r = t.stateNode, n = t.type;
          var i = t.memoizedProps;
          switch (r[Qe] = t, r[dr] = i, e = (t.mode & 1) !== 0, n) {
            case "dialog":
              $("cancel", r), $("close", r);
              break;
            case "iframe":
            case "object":
            case "embed":
              $("load", r);
              break;
            case "video":
            case "audio":
              for (l = 0; l < Vn.length; l++) $(Vn[l], r);
              break;
            case "source":
              $("error", r);
              break;
            case "img":
            case "image":
            case "link":
              $(
                "error",
                r
              ), $("load", r);
              break;
            case "details":
              $("toggle", r);
              break;
            case "input":
              Fa(r, i), $("invalid", r);
              break;
            case "select":
              r._wrapperState = { wasMultiple: !!i.multiple }, $("invalid", r);
              break;
            case "textarea":
              Ua(r, i), $("invalid", r);
          }
          $i(n, i), l = null;
          for (var o in i) if (i.hasOwnProperty(o)) {
            var u = i[o];
            o === "children" ? typeof u == "string" ? r.textContent !== u && (i.suppressHydrationWarning !== !0 && Fr(r.textContent, u, e), l = ["children", u]) : typeof u == "number" && r.textContent !== "" + u && (i.suppressHydrationWarning !== !0 && Fr(
              r.textContent,
              u,
              e
            ), l = ["children", "" + u]) : tr.hasOwnProperty(o) && u != null && o === "onScroll" && $("scroll", r);
          }
          switch (n) {
            case "input":
              Pr(r), $a(r, i, !0);
              break;
            case "textarea":
              Pr(r), Aa(r);
              break;
            case "select":
            case "option":
              break;
            default:
              typeof i.onClick == "function" && (r.onclick = fl);
          }
          r = l, t.updateQueue = r, r !== null && (t.flags |= 4);
        } else {
          o = l.nodeType === 9 ? l : l.ownerDocument, e === "http://www.w3.org/1999/xhtml" && (e = Tu(n)), e === "http://www.w3.org/1999/xhtml" ? n === "script" ? (e = o.createElement("div"), e.innerHTML = "<script><\/script>", e = e.removeChild(e.firstChild)) : typeof r.is == "string" ? e = o.createElement(n, { is: r.is }) : (e = o.createElement(n), n === "select" && (o = e, r.multiple ? o.multiple = !0 : r.size && (o.size = r.size))) : e = o.createElementNS(e, n), e[Qe] = t, e[dr] = r, nd(e, t, !1, !1), t.stateNode = e;
          e: {
            switch (o = Ui(n, r), n) {
              case "dialog":
                $("cancel", e), $("close", e), l = r;
                break;
              case "iframe":
              case "object":
              case "embed":
                $("load", e), l = r;
                break;
              case "video":
              case "audio":
                for (l = 0; l < Vn.length; l++) $(Vn[l], e);
                l = r;
                break;
              case "source":
                $("error", e), l = r;
                break;
              case "img":
              case "image":
              case "link":
                $(
                  "error",
                  e
                ), $("load", e), l = r;
                break;
              case "details":
                $("toggle", e), l = r;
                break;
              case "input":
                Fa(e, r), l = Mi(e, r), $("invalid", e);
                break;
              case "option":
                l = r;
                break;
              case "select":
                e._wrapperState = { wasMultiple: !!r.multiple }, l = W({}, r, { value: void 0 }), $("invalid", e);
                break;
              case "textarea":
                Ua(e, r), l = Ii(e, r), $("invalid", e);
                break;
              default:
                l = r;
            }
            $i(n, l), u = l;
            for (i in u) if (u.hasOwnProperty(i)) {
              var s = u[i];
              i === "style" ? Ou(e, s) : i === "dangerouslySetInnerHTML" ? (s = s ? s.__html : void 0, s != null && Ru(e, s)) : i === "children" ? typeof s == "string" ? (n !== "textarea" || s !== "") && nr(e, s) : typeof s == "number" && nr(e, "" + s) : i !== "suppressContentEditableWarning" && i !== "suppressHydrationWarning" && i !== "autoFocus" && (tr.hasOwnProperty(i) ? s != null && i === "onScroll" && $("scroll", e) : s != null && To(e, i, s, o));
            }
            switch (n) {
              case "input":
                Pr(e), $a(e, r, !1);
                break;
              case "textarea":
                Pr(e), Aa(e);
                break;
              case "option":
                r.value != null && e.setAttribute("value", "" + St(r.value));
                break;
              case "select":
                e.multiple = !!r.multiple, i = r.value, i != null ? dn(e, !!r.multiple, i, !1) : r.defaultValue != null && dn(
                  e,
                  !!r.multiple,
                  r.defaultValue,
                  !0
                );
                break;
              default:
                typeof l.onClick == "function" && (e.onclick = fl);
            }
            switch (n) {
              case "button":
              case "input":
              case "select":
              case "textarea":
                r = !!r.autoFocus;
                break e;
              case "img":
                r = !0;
                break e;
              default:
                r = !1;
            }
          }
          r && (t.flags |= 4);
        }
        t.ref !== null && (t.flags |= 512, t.flags |= 2097152);
      }
      return oe(t), null;
    case 6:
      if (e && t.stateNode != null) ld(e, t, e.memoizedProps, r);
      else {
        if (typeof r != "string" && t.stateNode === null) throw Error(b(166));
        if (n = $t(pr.current), $t(Ye.current), $r(t)) {
          if (r = t.stateNode, n = t.memoizedProps, r[Qe] = t, (i = r.nodeValue !== n) && (e = je, e !== null)) switch (e.tag) {
            case 3:
              Fr(r.nodeValue, n, (e.mode & 1) !== 0);
              break;
            case 5:
              e.memoizedProps.suppressHydrationWarning !== !0 && Fr(r.nodeValue, n, (e.mode & 1) !== 0);
          }
          i && (t.flags |= 4);
        } else r = (n.nodeType === 9 ? n : n.ownerDocument).createTextNode(r), r[Qe] = t, t.stateNode = r;
      }
      return oe(t), null;
    case 13:
      if (U(B), r = t.memoizedState, e === null || e.memoizedState !== null && e.memoizedState.dehydrated !== null) {
        if (A && be !== null && t.mode & 1 && !(t.flags & 128)) bc(), xn(), t.flags |= 98560, i = !1;
        else if (i = $r(t), r !== null && r.dehydrated !== null) {
          if (e === null) {
            if (!i) throw Error(b(318));
            if (i = t.memoizedState, i = i !== null ? i.dehydrated : null, !i) throw Error(b(317));
            i[Qe] = t;
          } else xn(), !(t.flags & 128) && (t.memoizedState = null), t.flags |= 4;
          oe(t), i = !1;
        } else $e !== null && (ko($e), $e = null), i = !0;
        if (!i) return t.flags & 65536 ? t : null;
      }
      return t.flags & 128 ? (t.lanes = n, t) : (r = r !== null, r !== (e !== null && e.memoizedState !== null) && r && (t.child.flags |= 8192, t.mode & 1 && (e === null || B.current & 1 ? q === 0 && (q = 3) : ma())), t.updateQueue !== null && (t.flags |= 4), oe(t), null);
    case 4:
      return kn(), po(e, t), e === null && ur(t.stateNode.containerInfo), oe(t), null;
    case 10:
      return Go(t.type._context), oe(t), null;
    case 17:
      return ye(t.type) && pl(), oe(t), null;
    case 19:
      if (U(B), i = t.memoizedState, i === null) return oe(t), null;
      if (r = (t.flags & 128) !== 0, o = i.rendering, o === null) if (r) Fn(i, !1);
      else {
        if (q !== 0 || e !== null && e.flags & 128) for (e = t.child; e !== null; ) {
          if (o = wl(e), o !== null) {
            for (t.flags |= 128, Fn(i, !1), r = o.updateQueue, r !== null && (t.updateQueue = r, t.flags |= 4), t.subtreeFlags = 0, r = n, n = t.child; n !== null; ) i = n, e = r, i.flags &= 14680066, o = i.alternate, o === null ? (i.childLanes = 0, i.lanes = e, i.child = null, i.subtreeFlags = 0, i.memoizedProps = null, i.memoizedState = null, i.updateQueue = null, i.dependencies = null, i.stateNode = null) : (i.childLanes = o.childLanes, i.lanes = o.lanes, i.child = o.child, i.subtreeFlags = 0, i.deletions = null, i.memoizedProps = o.memoizedProps, i.memoizedState = o.memoizedState, i.updateQueue = o.updateQueue, i.type = o.type, e = o.dependencies, i.dependencies = e === null ? null : { lanes: e.lanes, firstContext: e.firstContext }), n = n.sibling;
            return F(B, B.current & 1 | 2), t.child;
          }
          e = e.sibling;
        }
        i.tail !== null && Y() > jn && (t.flags |= 128, r = !0, Fn(i, !1), t.lanes = 4194304);
      }
      else {
        if (!r) if (e = wl(o), e !== null) {
          if (t.flags |= 128, r = !0, n = e.updateQueue, n !== null && (t.updateQueue = n, t.flags |= 4), Fn(i, !0), i.tail === null && i.tailMode === "hidden" && !o.alternate && !A) return oe(t), null;
        } else 2 * Y() - i.renderingStartTime > jn && n !== 1073741824 && (t.flags |= 128, r = !0, Fn(i, !1), t.lanes = 4194304);
        i.isBackwards ? (o.sibling = t.child, t.child = o) : (n = i.last, n !== null ? n.sibling = o : t.child = o, i.last = o);
      }
      return i.tail !== null ? (t = i.tail, i.rendering = t, i.tail = t.sibling, i.renderingStartTime = Y(), t.sibling = null, n = B.current, F(B, r ? n & 1 | 2 : n & 1), t) : (oe(t), null);
    case 22:
    case 23:
      return pa(), r = t.memoizedState !== null, e !== null && e.memoizedState !== null !== r && (t.flags |= 8192), r && t.mode & 1 ? ke & 1073741824 && (oe(t), t.subtreeFlags & 6 && (t.flags |= 8192)) : oe(t), null;
    case 24:
      return null;
    case 25:
      return null;
  }
  throw Error(b(156, t.tag));
}
function mm(e, t) {
  switch (Ko(t), t.tag) {
    case 1:
      return ye(t.type) && pl(), e = t.flags, e & 65536 ? (t.flags = e & -65537 | 128, t) : null;
    case 3:
      return kn(), U(ve), U(ue), na(), e = t.flags, e & 65536 && !(e & 128) ? (t.flags = e & -65537 | 128, t) : null;
    case 5:
      return ta(t), null;
    case 13:
      if (U(B), e = t.memoizedState, e !== null && e.dehydrated !== null) {
        if (t.alternate === null) throw Error(b(340));
        xn();
      }
      return e = t.flags, e & 65536 ? (t.flags = e & -65537 | 128, t) : null;
    case 19:
      return U(B), null;
    case 4:
      return kn(), null;
    case 10:
      return Go(t.type._context), null;
    case 22:
    case 23:
      return pa(), null;
    case 24:
      return null;
    default:
      return null;
  }
}
var Br = !1, se = !1, hm = typeof WeakSet == "function" ? WeakSet : Set, E = null;
function un(e, t) {
  var n = e.ref;
  if (n !== null) if (typeof n == "function") try {
    n(null);
  } catch (r) {
    H(e, t, r);
  }
  else n.current = null;
}
function mo(e, t, n) {
  try {
    n();
  } catch (r) {
    H(e, t, r);
  }
}
var Ps = !1;
function gm(e, t) {
  if (Ji = ul, e = uc(), Ho(e)) {
    if ("selectionStart" in e) var n = { start: e.selectionStart, end: e.selectionEnd };
    else e: {
      n = (n = e.ownerDocument) && n.defaultView || window;
      var r = n.getSelection && n.getSelection();
      if (r && r.rangeCount !== 0) {
        n = r.anchorNode;
        var l = r.anchorOffset, i = r.focusNode;
        r = r.focusOffset;
        try {
          n.nodeType, i.nodeType;
        } catch {
          n = null;
          break e;
        }
        var o = 0, u = -1, s = -1, c = 0, p = 0, d = e, m = null;
        t: for (; ; ) {
          for (var h; d !== n || l !== 0 && d.nodeType !== 3 || (u = o + l), d !== i || r !== 0 && d.nodeType !== 3 || (s = o + r), d.nodeType === 3 && (o += d.nodeValue.length), (h = d.firstChild) !== null; )
            m = d, d = h;
          for (; ; ) {
            if (d === e) break t;
            if (m === n && ++c === l && (u = o), m === i && ++p === r && (s = o), (h = d.nextSibling) !== null) break;
            d = m, m = d.parentNode;
          }
          d = h;
        }
        n = u === -1 || s === -1 ? null : { start: u, end: s };
      } else n = null;
    }
    n = n || { start: 0, end: 0 };
  } else n = null;
  for (Gi = { focusedElem: e, selectionRange: n }, ul = !1, E = t; E !== null; ) if (t = E, e = t.child, (t.subtreeFlags & 1028) !== 0 && e !== null) e.return = t, E = e;
  else for (; E !== null; ) {
    t = E;
    try {
      var y = t.alternate;
      if (t.flags & 1024) switch (t.tag) {
        case 0:
        case 11:
        case 15:
          break;
        case 1:
          if (y !== null) {
            var x = y.memoizedProps, N = y.memoizedState, g = t.stateNode, f = g.getSnapshotBeforeUpdate(t.elementType === t.type ? x : Ie(t.type, x), N);
            g.__reactInternalSnapshotBeforeUpdate = f;
          }
          break;
        case 3:
          var v = t.stateNode.containerInfo;
          v.nodeType === 1 ? v.textContent = "" : v.nodeType === 9 && v.documentElement && v.removeChild(v.documentElement);
          break;
        case 5:
        case 6:
        case 4:
        case 17:
          break;
        default:
          throw Error(b(163));
      }
    } catch (w) {
      H(t, t.return, w);
    }
    if (e = t.sibling, e !== null) {
      e.return = t.return, E = e;
      break;
    }
    E = t.return;
  }
  return y = Ps, Ps = !1, y;
}
function Gn(e, t, n) {
  var r = t.updateQueue;
  if (r = r !== null ? r.lastEffect : null, r !== null) {
    var l = r = r.next;
    do {
      if ((l.tag & e) === e) {
        var i = l.destroy;
        l.destroy = void 0, i !== void 0 && mo(t, n, i);
      }
      l = l.next;
    } while (l !== r);
  }
}
function Fl(e, t) {
  if (t = t.updateQueue, t = t !== null ? t.lastEffect : null, t !== null) {
    var n = t = t.next;
    do {
      if ((n.tag & e) === e) {
        var r = n.create;
        n.destroy = r();
      }
      n = n.next;
    } while (n !== t);
  }
}
function ho(e) {
  var t = e.ref;
  if (t !== null) {
    var n = e.stateNode;
    switch (e.tag) {
      case 5:
        e = n;
        break;
      default:
        e = n;
    }
    typeof t == "function" ? t(e) : t.current = e;
  }
}
function id(e) {
  var t = e.alternate;
  t !== null && (e.alternate = null, id(t)), e.child = null, e.deletions = null, e.sibling = null, e.tag === 5 && (t = e.stateNode, t !== null && (delete t[Qe], delete t[dr], delete t[eo], delete t[qp], delete t[Zp])), e.stateNode = null, e.return = null, e.dependencies = null, e.memoizedProps = null, e.memoizedState = null, e.pendingProps = null, e.stateNode = null, e.updateQueue = null;
}
function od(e) {
  return e.tag === 5 || e.tag === 3 || e.tag === 4;
}
function Ls(e) {
  e: for (; ; ) {
    for (; e.sibling === null; ) {
      if (e.return === null || od(e.return)) return null;
      e = e.return;
    }
    for (e.sibling.return = e.return, e = e.sibling; e.tag !== 5 && e.tag !== 6 && e.tag !== 18; ) {
      if (e.flags & 2 || e.child === null || e.tag === 4) continue e;
      e.child.return = e, e = e.child;
    }
    if (!(e.flags & 2)) return e.stateNode;
  }
}
function go(e, t, n) {
  var r = e.tag;
  if (r === 5 || r === 6) e = e.stateNode, t ? n.nodeType === 8 ? n.parentNode.insertBefore(e, t) : n.insertBefore(e, t) : (n.nodeType === 8 ? (t = n.parentNode, t.insertBefore(e, n)) : (t = n, t.appendChild(e)), n = n._reactRootContainer, n != null || t.onclick !== null || (t.onclick = fl));
  else if (r !== 4 && (e = e.child, e !== null)) for (go(e, t, n), e = e.sibling; e !== null; ) go(e, t, n), e = e.sibling;
}
function vo(e, t, n) {
  var r = e.tag;
  if (r === 5 || r === 6) e = e.stateNode, t ? n.insertBefore(e, t) : n.appendChild(e);
  else if (r !== 4 && (e = e.child, e !== null)) for (vo(e, t, n), e = e.sibling; e !== null; ) vo(e, t, n), e = e.sibling;
}
var ne = null, Fe = !1;
function ot(e, t, n) {
  for (n = n.child; n !== null; ) ad(e, t, n), n = n.sibling;
}
function ad(e, t, n) {
  if (Ke && typeof Ke.onCommitFiberUnmount == "function") try {
    Ke.onCommitFiberUnmount(Pl, n);
  } catch {
  }
  switch (n.tag) {
    case 5:
      se || un(n, t);
    case 6:
      var r = ne, l = Fe;
      ne = null, ot(e, t, n), ne = r, Fe = l, ne !== null && (Fe ? (e = ne, n = n.stateNode, e.nodeType === 8 ? e.parentNode.removeChild(n) : e.removeChild(n)) : ne.removeChild(n.stateNode));
      break;
    case 18:
      ne !== null && (Fe ? (e = ne, n = n.stateNode, e.nodeType === 8 ? di(e.parentNode, n) : e.nodeType === 1 && di(e, n), or(e)) : di(ne, n.stateNode));
      break;
    case 4:
      r = ne, l = Fe, ne = n.stateNode.containerInfo, Fe = !0, ot(e, t, n), ne = r, Fe = l;
      break;
    case 0:
    case 11:
    case 14:
    case 15:
      if (!se && (r = n.updateQueue, r !== null && (r = r.lastEffect, r !== null))) {
        l = r = r.next;
        do {
          var i = l, o = i.destroy;
          i = i.tag, o !== void 0 && (i & 2 || i & 4) && mo(n, t, o), l = l.next;
        } while (l !== r);
      }
      ot(e, t, n);
      break;
    case 1:
      if (!se && (un(n, t), r = n.stateNode, typeof r.componentWillUnmount == "function")) try {
        r.props = n.memoizedProps, r.state = n.memoizedState, r.componentWillUnmount();
      } catch (u) {
        H(n, t, u);
      }
      ot(e, t, n);
      break;
    case 21:
      ot(e, t, n);
      break;
    case 22:
      n.mode & 1 ? (se = (r = se) || n.memoizedState !== null, ot(e, t, n), se = r) : ot(e, t, n);
      break;
    default:
      ot(e, t, n);
  }
}
function Ts(e) {
  var t = e.updateQueue;
  if (t !== null) {
    e.updateQueue = null;
    var n = e.stateNode;
    n === null && (n = e.stateNode = new hm()), t.forEach(function(r) {
      var l = Nm.bind(null, e, r);
      n.has(r) || (n.add(r), r.then(l, l));
    });
  }
}
function Me(e, t) {
  var n = t.deletions;
  if (n !== null) for (var r = 0; r < n.length; r++) {
    var l = n[r];
    try {
      var i = e, o = t, u = o;
      e: for (; u !== null; ) {
        switch (u.tag) {
          case 5:
            ne = u.stateNode, Fe = !1;
            break e;
          case 3:
            ne = u.stateNode.containerInfo, Fe = !0;
            break e;
          case 4:
            ne = u.stateNode.containerInfo, Fe = !0;
            break e;
        }
        u = u.return;
      }
      if (ne === null) throw Error(b(160));
      ad(i, o, l), ne = null, Fe = !1;
      var s = l.alternate;
      s !== null && (s.return = null), l.return = null;
    } catch (c) {
      H(l, t, c);
    }
  }
  if (t.subtreeFlags & 12854) for (t = t.child; t !== null; ) sd(t, e), t = t.sibling;
}
function sd(e, t) {
  var n = e.alternate, r = e.flags;
  switch (e.tag) {
    case 0:
    case 11:
    case 14:
    case 15:
      if (Me(t, e), We(e), r & 4) {
        try {
          Gn(3, e, e.return), Fl(3, e);
        } catch (x) {
          H(e, e.return, x);
        }
        try {
          Gn(5, e, e.return);
        } catch (x) {
          H(e, e.return, x);
        }
      }
      break;
    case 1:
      Me(t, e), We(e), r & 512 && n !== null && un(n, n.return);
      break;
    case 5:
      if (Me(t, e), We(e), r & 512 && n !== null && un(n, n.return), e.flags & 32) {
        var l = e.stateNode;
        try {
          nr(l, "");
        } catch (x) {
          H(e, e.return, x);
        }
      }
      if (r & 4 && (l = e.stateNode, l != null)) {
        var i = e.memoizedProps, o = n !== null ? n.memoizedProps : i, u = e.type, s = e.updateQueue;
        if (e.updateQueue = null, s !== null) try {
          u === "input" && i.type === "radio" && i.name != null && Pu(l, i), Ui(u, o);
          var c = Ui(u, i);
          for (o = 0; o < s.length; o += 2) {
            var p = s[o], d = s[o + 1];
            p === "style" ? Ou(l, d) : p === "dangerouslySetInnerHTML" ? Ru(l, d) : p === "children" ? nr(l, d) : To(l, p, d, c);
          }
          switch (u) {
            case "input":
              Oi(l, i);
              break;
            case "textarea":
              Lu(l, i);
              break;
            case "select":
              var m = l._wrapperState.wasMultiple;
              l._wrapperState.wasMultiple = !!i.multiple;
              var h = i.value;
              h != null ? dn(l, !!i.multiple, h, !1) : m !== !!i.multiple && (i.defaultValue != null ? dn(
                l,
                !!i.multiple,
                i.defaultValue,
                !0
              ) : dn(l, !!i.multiple, i.multiple ? [] : "", !1));
          }
          l[dr] = i;
        } catch (x) {
          H(e, e.return, x);
        }
      }
      break;
    case 6:
      if (Me(t, e), We(e), r & 4) {
        if (e.stateNode === null) throw Error(b(162));
        l = e.stateNode, i = e.memoizedProps;
        try {
          l.nodeValue = i;
        } catch (x) {
          H(e, e.return, x);
        }
      }
      break;
    case 3:
      if (Me(t, e), We(e), r & 4 && n !== null && n.memoizedState.isDehydrated) try {
        or(t.containerInfo);
      } catch (x) {
        H(e, e.return, x);
      }
      break;
    case 4:
      Me(t, e), We(e);
      break;
    case 13:
      Me(t, e), We(e), l = e.child, l.flags & 8192 && (i = l.memoizedState !== null, l.stateNode.isHidden = i, !i || l.alternate !== null && l.alternate.memoizedState !== null || (da = Y())), r & 4 && Ts(e);
      break;
    case 22:
      if (p = n !== null && n.memoizedState !== null, e.mode & 1 ? (se = (c = se) || p, Me(t, e), se = c) : Me(t, e), We(e), r & 8192) {
        if (c = e.memoizedState !== null, (e.stateNode.isHidden = c) && !p && e.mode & 1) for (E = e, p = e.child; p !== null; ) {
          for (d = E = p; E !== null; ) {
            switch (m = E, h = m.child, m.tag) {
              case 0:
              case 11:
              case 14:
              case 15:
                Gn(4, m, m.return);
                break;
              case 1:
                un(m, m.return);
                var y = m.stateNode;
                if (typeof y.componentWillUnmount == "function") {
                  r = m, n = m.return;
                  try {
                    t = r, y.props = t.memoizedProps, y.state = t.memoizedState, y.componentWillUnmount();
                  } catch (x) {
                    H(r, n, x);
                  }
                }
                break;
              case 5:
                un(m, m.return);
                break;
              case 22:
                if (m.memoizedState !== null) {
                  Ms(d);
                  continue;
                }
            }
            h !== null ? (h.return = m, E = h) : Ms(d);
          }
          p = p.sibling;
        }
        e: for (p = null, d = e; ; ) {
          if (d.tag === 5) {
            if (p === null) {
              p = d;
              try {
                l = d.stateNode, c ? (i = l.style, typeof i.setProperty == "function" ? i.setProperty("display", "none", "important") : i.display = "none") : (u = d.stateNode, s = d.memoizedProps.style, o = s != null && s.hasOwnProperty("display") ? s.display : null, u.style.display = Mu("display", o));
              } catch (x) {
                H(e, e.return, x);
              }
            }
          } else if (d.tag === 6) {
            if (p === null) try {
              d.stateNode.nodeValue = c ? "" : d.memoizedProps;
            } catch (x) {
              H(e, e.return, x);
            }
          } else if ((d.tag !== 22 && d.tag !== 23 || d.memoizedState === null || d === e) && d.child !== null) {
            d.child.return = d, d = d.child;
            continue;
          }
          if (d === e) break e;
          for (; d.sibling === null; ) {
            if (d.return === null || d.return === e) break e;
            p === d && (p = null), d = d.return;
          }
          p === d && (p = null), d.sibling.return = d.return, d = d.sibling;
        }
      }
      break;
    case 19:
      Me(t, e), We(e), r & 4 && Ts(e);
      break;
    case 21:
      break;
    default:
      Me(
        t,
        e
      ), We(e);
  }
}
function We(e) {
  var t = e.flags;
  if (t & 2) {
    try {
      e: {
        for (var n = e.return; n !== null; ) {
          if (od(n)) {
            var r = n;
            break e;
          }
          n = n.return;
        }
        throw Error(b(160));
      }
      switch (r.tag) {
        case 5:
          var l = r.stateNode;
          r.flags & 32 && (nr(l, ""), r.flags &= -33);
          var i = Ls(e);
          vo(e, i, l);
          break;
        case 3:
        case 4:
          var o = r.stateNode.containerInfo, u = Ls(e);
          go(e, u, o);
          break;
        default:
          throw Error(b(161));
      }
    } catch (s) {
      H(e, e.return, s);
    }
    e.flags &= -3;
  }
  t & 4096 && (e.flags &= -4097);
}
function vm(e, t, n) {
  E = e, ud(e);
}
function ud(e, t, n) {
  for (var r = (e.mode & 1) !== 0; E !== null; ) {
    var l = E, i = l.child;
    if (l.tag === 22 && r) {
      var o = l.memoizedState !== null || Br;
      if (!o) {
        var u = l.alternate, s = u !== null && u.memoizedState !== null || se;
        u = Br;
        var c = se;
        if (Br = o, (se = s) && !c) for (E = l; E !== null; ) o = E, s = o.child, o.tag === 22 && o.memoizedState !== null ? Os(l) : s !== null ? (s.return = o, E = s) : Os(l);
        for (; i !== null; ) E = i, ud(i), i = i.sibling;
        E = l, Br = u, se = c;
      }
      Rs(e);
    } else l.subtreeFlags & 8772 && i !== null ? (i.return = l, E = i) : Rs(e);
  }
}
function Rs(e) {
  for (; E !== null; ) {
    var t = E;
    if (t.flags & 8772) {
      var n = t.alternate;
      try {
        if (t.flags & 8772) switch (t.tag) {
          case 0:
          case 11:
          case 15:
            se || Fl(5, t);
            break;
          case 1:
            var r = t.stateNode;
            if (t.flags & 4 && !se) if (n === null) r.componentDidMount();
            else {
              var l = t.elementType === t.type ? n.memoizedProps : Ie(t.type, n.memoizedProps);
              r.componentDidUpdate(l, n.memoizedState, r.__reactInternalSnapshotBeforeUpdate);
            }
            var i = t.updateQueue;
            i !== null && vs(t, i, r);
            break;
          case 3:
            var o = t.updateQueue;
            if (o !== null) {
              if (n = null, t.child !== null) switch (t.child.tag) {
                case 5:
                  n = t.child.stateNode;
                  break;
                case 1:
                  n = t.child.stateNode;
              }
              vs(t, o, n);
            }
            break;
          case 5:
            var u = t.stateNode;
            if (n === null && t.flags & 4) {
              n = u;
              var s = t.memoizedProps;
              switch (t.type) {
                case "button":
                case "input":
                case "select":
                case "textarea":
                  s.autoFocus && n.focus();
                  break;
                case "img":
                  s.src && (n.src = s.src);
              }
            }
            break;
          case 6:
            break;
          case 4:
            break;
          case 12:
            break;
          case 13:
            if (t.memoizedState === null) {
              var c = t.alternate;
              if (c !== null) {
                var p = c.memoizedState;
                if (p !== null) {
                  var d = p.dehydrated;
                  d !== null && or(d);
                }
              }
            }
            break;
          case 19:
          case 17:
          case 21:
          case 22:
          case 23:
          case 25:
            break;
          default:
            throw Error(b(163));
        }
        se || t.flags & 512 && ho(t);
      } catch (m) {
        H(t, t.return, m);
      }
    }
    if (t === e) {
      E = null;
      break;
    }
    if (n = t.sibling, n !== null) {
      n.return = t.return, E = n;
      break;
    }
    E = t.return;
  }
}
function Ms(e) {
  for (; E !== null; ) {
    var t = E;
    if (t === e) {
      E = null;
      break;
    }
    var n = t.sibling;
    if (n !== null) {
      n.return = t.return, E = n;
      break;
    }
    E = t.return;
  }
}
function Os(e) {
  for (; E !== null; ) {
    var t = E;
    try {
      switch (t.tag) {
        case 0:
        case 11:
        case 15:
          var n = t.return;
          try {
            Fl(4, t);
          } catch (s) {
            H(t, n, s);
          }
          break;
        case 1:
          var r = t.stateNode;
          if (typeof r.componentDidMount == "function") {
            var l = t.return;
            try {
              r.componentDidMount();
            } catch (s) {
              H(t, l, s);
            }
          }
          var i = t.return;
          try {
            ho(t);
          } catch (s) {
            H(t, i, s);
          }
          break;
        case 5:
          var o = t.return;
          try {
            ho(t);
          } catch (s) {
            H(t, o, s);
          }
      }
    } catch (s) {
      H(t, t.return, s);
    }
    if (t === e) {
      E = null;
      break;
    }
    var u = t.sibling;
    if (u !== null) {
      u.return = t.return, E = u;
      break;
    }
    E = t.return;
  }
}
var ym = Math.ceil, jl = lt.ReactCurrentDispatcher, ua = lt.ReactCurrentOwner, Pe = lt.ReactCurrentBatchConfig, O = 0, te = null, X = null, re = 0, ke = 0, cn = Ct(0), q = 0, vr = null, Qt = 0, $l = 0, ca = 0, qn = null, he = null, da = 0, jn = 1 / 0, Xe = null, Sl = !1, yo = null, wt = null, Vr = !1, ft = null, Nl = 0, Zn = 0, xo = null, tl = -1, nl = 0;
function de() {
  return O & 6 ? Y() : tl !== -1 ? tl : tl = Y();
}
function kt(e) {
  return e.mode & 1 ? O & 2 && re !== 0 ? re & -re : tm.transition !== null ? (nl === 0 && (nl = Ku()), nl) : (e = I, e !== 0 || (e = window.event, e = e === void 0 ? 16 : ec(e.type)), e) : 1;
}
function Be(e, t, n, r) {
  if (50 < Zn) throw Zn = 0, xo = null, Error(b(185));
  wr(e, n, r), (!(O & 2) || e !== te) && (e === te && (!(O & 2) && ($l |= n), q === 4 && ct(e, re)), xe(e, r), n === 1 && O === 0 && !(t.mode & 1) && (jn = Y() + 500, Ol && _t()));
}
function xe(e, t) {
  var n = e.callbackNode;
  tp(e, t);
  var r = sl(e, e === te ? re : 0);
  if (r === 0) n !== null && Wa(n), e.callbackNode = null, e.callbackPriority = 0;
  else if (t = r & -r, e.callbackPriority !== t) {
    if (n != null && Wa(n), t === 1) e.tag === 0 ? em(Ds.bind(null, e)) : xc(Ds.bind(null, e)), Jp(function() {
      !(O & 6) && _t();
    }), n = null;
    else {
      switch (Yu(r)) {
        case 1:
          n = Io;
          break;
        case 4:
          n = Hu;
          break;
        case 16:
          n = al;
          break;
        case 536870912:
          n = Qu;
          break;
        default:
          n = al;
      }
      n = vd(n, cd.bind(null, e));
    }
    e.callbackPriority = t, e.callbackNode = n;
  }
}
function cd(e, t) {
  if (tl = -1, nl = 0, O & 6) throw Error(b(327));
  var n = e.callbackNode;
  if (gn() && e.callbackNode !== n) return null;
  var r = sl(e, e === te ? re : 0);
  if (r === 0) return null;
  if (r & 30 || r & e.expiredLanes || t) t = El(e, r);
  else {
    t = r;
    var l = O;
    O |= 2;
    var i = fd();
    (te !== e || re !== t) && (Xe = null, jn = Y() + 500, Ut(e, t));
    do
      try {
        km();
        break;
      } catch (u) {
        dd(e, u);
      }
    while (!0);
    Jo(), jl.current = i, O = l, X !== null ? t = 0 : (te = null, re = 0, t = q);
  }
  if (t !== 0) {
    if (t === 2 && (l = Hi(e), l !== 0 && (r = l, t = wo(e, l))), t === 1) throw n = vr, Ut(e, 0), ct(e, r), xe(e, Y()), n;
    if (t === 6) ct(e, r);
    else {
      if (l = e.current.alternate, !(r & 30) && !xm(l) && (t = El(e, r), t === 2 && (i = Hi(e), i !== 0 && (r = i, t = wo(e, i))), t === 1)) throw n = vr, Ut(e, 0), ct(e, r), xe(e, Y()), n;
      switch (e.finishedWork = l, e.finishedLanes = r, t) {
        case 0:
        case 1:
          throw Error(b(345));
        case 2:
          Dt(e, he, Xe);
          break;
        case 3:
          if (ct(e, r), (r & 130023424) === r && (t = da + 500 - Y(), 10 < t)) {
            if (sl(e, 0) !== 0) break;
            if (l = e.suspendedLanes, (l & r) !== r) {
              de(), e.pingedLanes |= e.suspendedLanes & l;
              break;
            }
            e.timeoutHandle = Zi(Dt.bind(null, e, he, Xe), t);
            break;
          }
          Dt(e, he, Xe);
          break;
        case 4:
          if (ct(e, r), (r & 4194240) === r) break;
          for (t = e.eventTimes, l = -1; 0 < r; ) {
            var o = 31 - Ae(r);
            i = 1 << o, o = t[o], o > l && (l = o), r &= ~i;
          }
          if (r = l, r = Y() - r, r = (120 > r ? 120 : 480 > r ? 480 : 1080 > r ? 1080 : 1920 > r ? 1920 : 3e3 > r ? 3e3 : 4320 > r ? 4320 : 1960 * ym(r / 1960)) - r, 10 < r) {
            e.timeoutHandle = Zi(Dt.bind(null, e, he, Xe), r);
            break;
          }
          Dt(e, he, Xe);
          break;
        case 5:
          Dt(e, he, Xe);
          break;
        default:
          throw Error(b(329));
      }
    }
  }
  return xe(e, Y()), e.callbackNode === n ? cd.bind(null, e) : null;
}
function wo(e, t) {
  var n = qn;
  return e.current.memoizedState.isDehydrated && (Ut(e, t).flags |= 256), e = El(e, t), e !== 2 && (t = he, he = n, t !== null && ko(t)), e;
}
function ko(e) {
  he === null ? he = e : he.push.apply(he, e);
}
function xm(e) {
  for (var t = e; ; ) {
    if (t.flags & 16384) {
      var n = t.updateQueue;
      if (n !== null && (n = n.stores, n !== null)) for (var r = 0; r < n.length; r++) {
        var l = n[r], i = l.getSnapshot;
        l = l.value;
        try {
          if (!Ve(i(), l)) return !1;
        } catch {
          return !1;
        }
      }
    }
    if (n = t.child, t.subtreeFlags & 16384 && n !== null) n.return = t, t = n;
    else {
      if (t === e) break;
      for (; t.sibling === null; ) {
        if (t.return === null || t.return === e) return !0;
        t = t.return;
      }
      t.sibling.return = t.return, t = t.sibling;
    }
  }
  return !0;
}
function ct(e, t) {
  for (t &= ~ca, t &= ~$l, e.suspendedLanes |= t, e.pingedLanes &= ~t, e = e.expirationTimes; 0 < t; ) {
    var n = 31 - Ae(t), r = 1 << n;
    e[n] = -1, t &= ~r;
  }
}
function Ds(e) {
  if (O & 6) throw Error(b(327));
  gn();
  var t = sl(e, 0);
  if (!(t & 1)) return xe(e, Y()), null;
  var n = El(e, t);
  if (e.tag !== 0 && n === 2) {
    var r = Hi(e);
    r !== 0 && (t = r, n = wo(e, r));
  }
  if (n === 1) throw n = vr, Ut(e, 0), ct(e, t), xe(e, Y()), n;
  if (n === 6) throw Error(b(345));
  return e.finishedWork = e.current.alternate, e.finishedLanes = t, Dt(e, he, Xe), xe(e, Y()), null;
}
function fa(e, t) {
  var n = O;
  O |= 1;
  try {
    return e(t);
  } finally {
    O = n, O === 0 && (jn = Y() + 500, Ol && _t());
  }
}
function Kt(e) {
  ft !== null && ft.tag === 0 && !(O & 6) && gn();
  var t = O;
  O |= 1;
  var n = Pe.transition, r = I;
  try {
    if (Pe.transition = null, I = 1, e) return e();
  } finally {
    I = r, Pe.transition = n, O = t, !(O & 6) && _t();
  }
}
function pa() {
  ke = cn.current, U(cn);
}
function Ut(e, t) {
  e.finishedWork = null, e.finishedLanes = 0;
  var n = e.timeoutHandle;
  if (n !== -1 && (e.timeoutHandle = -1, Xp(n)), X !== null) for (n = X.return; n !== null; ) {
    var r = n;
    switch (Ko(r), r.tag) {
      case 1:
        r = r.type.childContextTypes, r != null && pl();
        break;
      case 3:
        kn(), U(ve), U(ue), na();
        break;
      case 5:
        ta(r);
        break;
      case 4:
        kn();
        break;
      case 13:
        U(B);
        break;
      case 19:
        U(B);
        break;
      case 10:
        Go(r.type._context);
        break;
      case 22:
      case 23:
        pa();
    }
    n = n.return;
  }
  if (te = e, X = e = bt(e.current, null), re = ke = t, q = 0, vr = null, ca = $l = Qt = 0, he = qn = null, Ft !== null) {
    for (t = 0; t < Ft.length; t++) if (n = Ft[t], r = n.interleaved, r !== null) {
      n.interleaved = null;
      var l = r.next, i = n.pending;
      if (i !== null) {
        var o = i.next;
        i.next = l, r.next = o;
      }
      n.pending = r;
    }
    Ft = null;
  }
  return e;
}
function dd(e, t) {
  do {
    var n = X;
    try {
      if (Jo(), qr.current = bl, kl) {
        for (var r = V.memoizedState; r !== null; ) {
          var l = r.queue;
          l !== null && (l.pending = null), r = r.next;
        }
        kl = !1;
      }
      if (Ht = 0, ee = G = V = null, Jn = !1, mr = 0, ua.current = null, n === null || n.return === null) {
        q = 1, vr = t, X = null;
        break;
      }
      e: {
        var i = e, o = n.return, u = n, s = t;
        if (t = re, u.flags |= 32768, s !== null && typeof s == "object" && typeof s.then == "function") {
          var c = s, p = u, d = p.tag;
          if (!(p.mode & 1) && (d === 0 || d === 11 || d === 15)) {
            var m = p.alternate;
            m ? (p.updateQueue = m.updateQueue, p.memoizedState = m.memoizedState, p.lanes = m.lanes) : (p.updateQueue = null, p.memoizedState = null);
          }
          var h = js(o);
          if (h !== null) {
            h.flags &= -257, Ss(h, o, u, i, t), h.mode & 1 && bs(i, c, t), t = h, s = c;
            var y = t.updateQueue;
            if (y === null) {
              var x = /* @__PURE__ */ new Set();
              x.add(s), t.updateQueue = x;
            } else y.add(s);
            break e;
          } else {
            if (!(t & 1)) {
              bs(i, c, t), ma();
              break e;
            }
            s = Error(b(426));
          }
        } else if (A && u.mode & 1) {
          var N = js(o);
          if (N !== null) {
            !(N.flags & 65536) && (N.flags |= 256), Ss(N, o, u, i, t), Yo(bn(s, u));
            break e;
          }
        }
        i = s = bn(s, u), q !== 4 && (q = 2), qn === null ? qn = [i] : qn.push(i), i = o;
        do {
          switch (i.tag) {
            case 3:
              i.flags |= 65536, t &= -t, i.lanes |= t;
              var g = Yc(i, s, t);
              gs(i, g);
              break e;
            case 1:
              u = s;
              var f = i.type, v = i.stateNode;
              if (!(i.flags & 128) && (typeof f.getDerivedStateFromError == "function" || v !== null && typeof v.componentDidCatch == "function" && (wt === null || !wt.has(v)))) {
                i.flags |= 65536, t &= -t, i.lanes |= t;
                var w = Xc(i, u, t);
                gs(i, w);
                break e;
              }
          }
          i = i.return;
        } while (i !== null);
      }
      md(n);
    } catch (j) {
      t = j, X === n && n !== null && (X = n = n.return);
      continue;
    }
    break;
  } while (!0);
}
function fd() {
  var e = jl.current;
  return jl.current = bl, e === null ? bl : e;
}
function ma() {
  (q === 0 || q === 3 || q === 2) && (q = 4), te === null || !(Qt & 268435455) && !($l & 268435455) || ct(te, re);
}
function El(e, t) {
  var n = O;
  O |= 2;
  var r = fd();
  (te !== e || re !== t) && (Xe = null, Ut(e, t));
  do
    try {
      wm();
      break;
    } catch (l) {
      dd(e, l);
    }
  while (!0);
  if (Jo(), O = n, jl.current = r, X !== null) throw Error(b(261));
  return te = null, re = 0, q;
}
function wm() {
  for (; X !== null; ) pd(X);
}
function km() {
  for (; X !== null && !Qf(); ) pd(X);
}
function pd(e) {
  var t = gd(e.alternate, e, ke);
  e.memoizedProps = e.pendingProps, t === null ? md(e) : X = t, ua.current = null;
}
function md(e) {
  var t = e;
  do {
    var n = t.alternate;
    if (e = t.return, t.flags & 32768) {
      if (n = mm(n, t), n !== null) {
        n.flags &= 32767, X = n;
        return;
      }
      if (e !== null) e.flags |= 32768, e.subtreeFlags = 0, e.deletions = null;
      else {
        q = 6, X = null;
        return;
      }
    } else if (n = pm(n, t, ke), n !== null) {
      X = n;
      return;
    }
    if (t = t.sibling, t !== null) {
      X = t;
      return;
    }
    X = t = e;
  } while (t !== null);
  q === 0 && (q = 5);
}
function Dt(e, t, n) {
  var r = I, l = Pe.transition;
  try {
    Pe.transition = null, I = 1, bm(e, t, n, r);
  } finally {
    Pe.transition = l, I = r;
  }
  return null;
}
function bm(e, t, n, r) {
  do
    gn();
  while (ft !== null);
  if (O & 6) throw Error(b(327));
  n = e.finishedWork;
  var l = e.finishedLanes;
  if (n === null) return null;
  if (e.finishedWork = null, e.finishedLanes = 0, n === e.current) throw Error(b(177));
  e.callbackNode = null, e.callbackPriority = 0;
  var i = n.lanes | n.childLanes;
  if (np(e, i), e === te && (X = te = null, re = 0), !(n.subtreeFlags & 2064) && !(n.flags & 2064) || Vr || (Vr = !0, vd(al, function() {
    return gn(), null;
  })), i = (n.flags & 15990) !== 0, n.subtreeFlags & 15990 || i) {
    i = Pe.transition, Pe.transition = null;
    var o = I;
    I = 1;
    var u = O;
    O |= 4, ua.current = null, gm(e, n), sd(n, e), Bp(Gi), ul = !!Ji, Gi = Ji = null, e.current = n, vm(n), Kf(), O = u, I = o, Pe.transition = i;
  } else e.current = n;
  if (Vr && (Vr = !1, ft = e, Nl = l), i = e.pendingLanes, i === 0 && (wt = null), Jf(n.stateNode), xe(e, Y()), t !== null) for (r = e.onRecoverableError, n = 0; n < t.length; n++) l = t[n], r(l.value, { componentStack: l.stack, digest: l.digest });
  if (Sl) throw Sl = !1, e = yo, yo = null, e;
  return Nl & 1 && e.tag !== 0 && gn(), i = e.pendingLanes, i & 1 ? e === xo ? Zn++ : (Zn = 0, xo = e) : Zn = 0, _t(), null;
}
function gn() {
  if (ft !== null) {
    var e = Yu(Nl), t = Pe.transition, n = I;
    try {
      if (Pe.transition = null, I = 16 > e ? 16 : e, ft === null) var r = !1;
      else {
        if (e = ft, ft = null, Nl = 0, O & 6) throw Error(b(331));
        var l = O;
        for (O |= 4, E = e.current; E !== null; ) {
          var i = E, o = i.child;
          if (E.flags & 16) {
            var u = i.deletions;
            if (u !== null) {
              for (var s = 0; s < u.length; s++) {
                var c = u[s];
                for (E = c; E !== null; ) {
                  var p = E;
                  switch (p.tag) {
                    case 0:
                    case 11:
                    case 15:
                      Gn(8, p, i);
                  }
                  var d = p.child;
                  if (d !== null) d.return = p, E = d;
                  else for (; E !== null; ) {
                    p = E;
                    var m = p.sibling, h = p.return;
                    if (id(p), p === c) {
                      E = null;
                      break;
                    }
                    if (m !== null) {
                      m.return = h, E = m;
                      break;
                    }
                    E = h;
                  }
                }
              }
              var y = i.alternate;
              if (y !== null) {
                var x = y.child;
                if (x !== null) {
                  y.child = null;
                  do {
                    var N = x.sibling;
                    x.sibling = null, x = N;
                  } while (x !== null);
                }
              }
              E = i;
            }
          }
          if (i.subtreeFlags & 2064 && o !== null) o.return = i, E = o;
          else e: for (; E !== null; ) {
            if (i = E, i.flags & 2048) switch (i.tag) {
              case 0:
              case 11:
              case 15:
                Gn(9, i, i.return);
            }
            var g = i.sibling;
            if (g !== null) {
              g.return = i.return, E = g;
              break e;
            }
            E = i.return;
          }
        }
        var f = e.current;
        for (E = f; E !== null; ) {
          o = E;
          var v = o.child;
          if (o.subtreeFlags & 2064 && v !== null) v.return = o, E = v;
          else e: for (o = f; E !== null; ) {
            if (u = E, u.flags & 2048) try {
              switch (u.tag) {
                case 0:
                case 11:
                case 15:
                  Fl(9, u);
              }
            } catch (j) {
              H(u, u.return, j);
            }
            if (u === o) {
              E = null;
              break e;
            }
            var w = u.sibling;
            if (w !== null) {
              w.return = u.return, E = w;
              break e;
            }
            E = u.return;
          }
        }
        if (O = l, _t(), Ke && typeof Ke.onPostCommitFiberRoot == "function") try {
          Ke.onPostCommitFiberRoot(Pl, e);
        } catch {
        }
        r = !0;
      }
      return r;
    } finally {
      I = n, Pe.transition = t;
    }
  }
  return !1;
}
function Is(e, t, n) {
  t = bn(n, t), t = Yc(e, t, 1), e = xt(e, t, 1), t = de(), e !== null && (wr(e, 1, t), xe(e, t));
}
function H(e, t, n) {
  if (e.tag === 3) Is(e, e, n);
  else for (; t !== null; ) {
    if (t.tag === 3) {
      Is(t, e, n);
      break;
    } else if (t.tag === 1) {
      var r = t.stateNode;
      if (typeof t.type.getDerivedStateFromError == "function" || typeof r.componentDidCatch == "function" && (wt === null || !wt.has(r))) {
        e = bn(n, e), e = Xc(t, e, 1), t = xt(t, e, 1), e = de(), t !== null && (wr(t, 1, e), xe(t, e));
        break;
      }
    }
    t = t.return;
  }
}
function jm(e, t, n) {
  var r = e.pingCache;
  r !== null && r.delete(t), t = de(), e.pingedLanes |= e.suspendedLanes & n, te === e && (re & n) === n && (q === 4 || q === 3 && (re & 130023424) === re && 500 > Y() - da ? Ut(e, 0) : ca |= n), xe(e, t);
}
function hd(e, t) {
  t === 0 && (e.mode & 1 ? (t = Rr, Rr <<= 1, !(Rr & 130023424) && (Rr = 4194304)) : t = 1);
  var n = de();
  e = nt(e, t), e !== null && (wr(e, t, n), xe(e, n));
}
function Sm(e) {
  var t = e.memoizedState, n = 0;
  t !== null && (n = t.retryLane), hd(e, n);
}
function Nm(e, t) {
  var n = 0;
  switch (e.tag) {
    case 13:
      var r = e.stateNode, l = e.memoizedState;
      l !== null && (n = l.retryLane);
      break;
    case 19:
      r = e.stateNode;
      break;
    default:
      throw Error(b(314));
  }
  r !== null && r.delete(t), hd(e, n);
}
var gd;
gd = function(e, t, n) {
  if (e !== null) if (e.memoizedProps !== t.pendingProps || ve.current) ge = !0;
  else {
    if (!(e.lanes & n) && !(t.flags & 128)) return ge = !1, fm(e, t, n);
    ge = !!(e.flags & 131072);
  }
  else ge = !1, A && t.flags & 1048576 && wc(t, gl, t.index);
  switch (t.lanes = 0, t.tag) {
    case 2:
      var r = t.type;
      el(e, t), e = t.pendingProps;
      var l = yn(t, ue.current);
      hn(t, n), l = la(null, t, r, e, l, n);
      var i = ia();
      return t.flags |= 1, typeof l == "object" && l !== null && typeof l.render == "function" && l.$$typeof === void 0 ? (t.tag = 1, t.memoizedState = null, t.updateQueue = null, ye(r) ? (i = !0, ml(t)) : i = !1, t.memoizedState = l.state !== null && l.state !== void 0 ? l.state : null, Zo(t), l.updater = Il, t.stateNode = l, l._reactInternals = t, oo(t, r, e, n), t = uo(null, t, r, !0, i, n)) : (t.tag = 0, A && i && Qo(t), ce(null, t, l, n), t = t.child), t;
    case 16:
      r = t.elementType;
      e: {
        switch (el(e, t), e = t.pendingProps, l = r._init, r = l(r._payload), t.type = r, l = t.tag = Cm(r), e = Ie(r, e), l) {
          case 0:
            t = so(null, t, r, e, n);
            break e;
          case 1:
            t = Cs(null, t, r, e, n);
            break e;
          case 11:
            t = Ns(null, t, r, e, n);
            break e;
          case 14:
            t = Es(null, t, r, Ie(r.type, e), n);
            break e;
        }
        throw Error(b(
          306,
          r,
          ""
        ));
      }
      return t;
    case 0:
      return r = t.type, l = t.pendingProps, l = t.elementType === r ? l : Ie(r, l), so(e, t, r, l, n);
    case 1:
      return r = t.type, l = t.pendingProps, l = t.elementType === r ? l : Ie(r, l), Cs(e, t, r, l, n);
    case 3:
      e: {
        if (Zc(t), e === null) throw Error(b(387));
        r = t.pendingProps, i = t.memoizedState, l = i.element, Ec(e, t), xl(t, r, null, n);
        var o = t.memoizedState;
        if (r = o.element, i.isDehydrated) if (i = { element: r, isDehydrated: !1, cache: o.cache, pendingSuspenseBoundaries: o.pendingSuspenseBoundaries, transitions: o.transitions }, t.updateQueue.baseState = i, t.memoizedState = i, t.flags & 256) {
          l = bn(Error(b(423)), t), t = _s(e, t, r, n, l);
          break e;
        } else if (r !== l) {
          l = bn(Error(b(424)), t), t = _s(e, t, r, n, l);
          break e;
        } else for (be = yt(t.stateNode.containerInfo.firstChild), je = t, A = !0, $e = null, n = Sc(t, null, r, n), t.child = n; n; ) n.flags = n.flags & -3 | 4096, n = n.sibling;
        else {
          if (xn(), r === l) {
            t = rt(e, t, n);
            break e;
          }
          ce(e, t, r, n);
        }
        t = t.child;
      }
      return t;
    case 5:
      return Cc(t), e === null && ro(t), r = t.type, l = t.pendingProps, i = e !== null ? e.memoizedProps : null, o = l.children, qi(r, l) ? o = null : i !== null && qi(r, i) && (t.flags |= 32), qc(e, t), ce(e, t, o, n), t.child;
    case 6:
      return e === null && ro(t), null;
    case 13:
      return ed(e, t, n);
    case 4:
      return ea(t, t.stateNode.containerInfo), r = t.pendingProps, e === null ? t.child = wn(t, null, r, n) : ce(e, t, r, n), t.child;
    case 11:
      return r = t.type, l = t.pendingProps, l = t.elementType === r ? l : Ie(r, l), Ns(e, t, r, l, n);
    case 7:
      return ce(e, t, t.pendingProps, n), t.child;
    case 8:
      return ce(e, t, t.pendingProps.children, n), t.child;
    case 12:
      return ce(e, t, t.pendingProps.children, n), t.child;
    case 10:
      e: {
        if (r = t.type._context, l = t.pendingProps, i = t.memoizedProps, o = l.value, F(vl, r._currentValue), r._currentValue = o, i !== null) if (Ve(i.value, o)) {
          if (i.children === l.children && !ve.current) {
            t = rt(e, t, n);
            break e;
          }
        } else for (i = t.child, i !== null && (i.return = t); i !== null; ) {
          var u = i.dependencies;
          if (u !== null) {
            o = i.child;
            for (var s = u.firstContext; s !== null; ) {
              if (s.context === r) {
                if (i.tag === 1) {
                  s = Ze(-1, n & -n), s.tag = 2;
                  var c = i.updateQueue;
                  if (c !== null) {
                    c = c.shared;
                    var p = c.pending;
                    p === null ? s.next = s : (s.next = p.next, p.next = s), c.pending = s;
                  }
                }
                i.lanes |= n, s = i.alternate, s !== null && (s.lanes |= n), lo(
                  i.return,
                  n,
                  t
                ), u.lanes |= n;
                break;
              }
              s = s.next;
            }
          } else if (i.tag === 10) o = i.type === t.type ? null : i.child;
          else if (i.tag === 18) {
            if (o = i.return, o === null) throw Error(b(341));
            o.lanes |= n, u = o.alternate, u !== null && (u.lanes |= n), lo(o, n, t), o = i.sibling;
          } else o = i.child;
          if (o !== null) o.return = i;
          else for (o = i; o !== null; ) {
            if (o === t) {
              o = null;
              break;
            }
            if (i = o.sibling, i !== null) {
              i.return = o.return, o = i;
              break;
            }
            o = o.return;
          }
          i = o;
        }
        ce(e, t, l.children, n), t = t.child;
      }
      return t;
    case 9:
      return l = t.type, r = t.pendingProps.children, hn(t, n), l = Le(l), r = r(l), t.flags |= 1, ce(e, t, r, n), t.child;
    case 14:
      return r = t.type, l = Ie(r, t.pendingProps), l = Ie(r.type, l), Es(e, t, r, l, n);
    case 15:
      return Jc(e, t, t.type, t.pendingProps, n);
    case 17:
      return r = t.type, l = t.pendingProps, l = t.elementType === r ? l : Ie(r, l), el(e, t), t.tag = 1, ye(r) ? (e = !0, ml(t)) : e = !1, hn(t, n), Kc(t, r, l), oo(t, r, l, n), uo(null, t, r, !0, e, n);
    case 19:
      return td(e, t, n);
    case 22:
      return Gc(e, t, n);
  }
  throw Error(b(156, t.tag));
};
function vd(e, t) {
  return Wu(e, t);
}
function Em(e, t, n, r) {
  this.tag = e, this.key = n, this.sibling = this.child = this.return = this.stateNode = this.type = this.elementType = null, this.index = 0, this.ref = null, this.pendingProps = t, this.dependencies = this.memoizedState = this.updateQueue = this.memoizedProps = null, this.mode = r, this.subtreeFlags = this.flags = 0, this.deletions = null, this.childLanes = this.lanes = 0, this.alternate = null;
}
function ze(e, t, n, r) {
  return new Em(e, t, n, r);
}
function ha(e) {
  return e = e.prototype, !(!e || !e.isReactComponent);
}
function Cm(e) {
  if (typeof e == "function") return ha(e) ? 1 : 0;
  if (e != null) {
    if (e = e.$$typeof, e === Mo) return 11;
    if (e === Oo) return 14;
  }
  return 2;
}
function bt(e, t) {
  var n = e.alternate;
  return n === null ? (n = ze(e.tag, t, e.key, e.mode), n.elementType = e.elementType, n.type = e.type, n.stateNode = e.stateNode, n.alternate = e, e.alternate = n) : (n.pendingProps = t, n.type = e.type, n.flags = 0, n.subtreeFlags = 0, n.deletions = null), n.flags = e.flags & 14680064, n.childLanes = e.childLanes, n.lanes = e.lanes, n.child = e.child, n.memoizedProps = e.memoizedProps, n.memoizedState = e.memoizedState, n.updateQueue = e.updateQueue, t = e.dependencies, n.dependencies = t === null ? null : { lanes: t.lanes, firstContext: t.firstContext }, n.sibling = e.sibling, n.index = e.index, n.ref = e.ref, n;
}
function rl(e, t, n, r, l, i) {
  var o = 2;
  if (r = e, typeof e == "function") ha(e) && (o = 1);
  else if (typeof e == "string") o = 5;
  else e: switch (e) {
    case Zt:
      return At(n.children, l, i, t);
    case Ro:
      o = 8, l |= 8;
      break;
    case Pi:
      return e = ze(12, n, t, l | 2), e.elementType = Pi, e.lanes = i, e;
    case Li:
      return e = ze(13, n, t, l), e.elementType = Li, e.lanes = i, e;
    case Ti:
      return e = ze(19, n, t, l), e.elementType = Ti, e.lanes = i, e;
    case Cu:
      return Ul(n, l, i, t);
    default:
      if (typeof e == "object" && e !== null) switch (e.$$typeof) {
        case Nu:
          o = 10;
          break e;
        case Eu:
          o = 9;
          break e;
        case Mo:
          o = 11;
          break e;
        case Oo:
          o = 14;
          break e;
        case at:
          o = 16, r = null;
          break e;
      }
      throw Error(b(130, e == null ? e : typeof e, ""));
  }
  return t = ze(o, n, t, l), t.elementType = e, t.type = r, t.lanes = i, t;
}
function At(e, t, n, r) {
  return e = ze(7, e, r, t), e.lanes = n, e;
}
function Ul(e, t, n, r) {
  return e = ze(22, e, r, t), e.elementType = Cu, e.lanes = n, e.stateNode = { isHidden: !1 }, e;
}
function xi(e, t, n) {
  return e = ze(6, e, null, t), e.lanes = n, e;
}
function wi(e, t, n) {
  return t = ze(4, e.children !== null ? e.children : [], e.key, t), t.lanes = n, t.stateNode = { containerInfo: e.containerInfo, pendingChildren: null, implementation: e.implementation }, t;
}
function _m(e, t, n, r, l) {
  this.tag = t, this.containerInfo = e, this.finishedWork = this.pingCache = this.current = this.pendingChildren = null, this.timeoutHandle = -1, this.callbackNode = this.pendingContext = this.context = null, this.callbackPriority = 0, this.eventTimes = ei(0), this.expirationTimes = ei(-1), this.entangledLanes = this.finishedLanes = this.mutableReadLanes = this.expiredLanes = this.pingedLanes = this.suspendedLanes = this.pendingLanes = 0, this.entanglements = ei(0), this.identifierPrefix = r, this.onRecoverableError = l, this.mutableSourceEagerHydrationData = null;
}
function ga(e, t, n, r, l, i, o, u, s) {
  return e = new _m(e, t, n, u, s), t === 1 ? (t = 1, i === !0 && (t |= 8)) : t = 0, i = ze(3, null, null, t), e.current = i, i.stateNode = e, i.memoizedState = { element: r, isDehydrated: n, cache: null, transitions: null, pendingSuspenseBoundaries: null }, Zo(i), e;
}
function zm(e, t, n) {
  var r = 3 < arguments.length && arguments[3] !== void 0 ? arguments[3] : null;
  return { $$typeof: qt, key: r == null ? null : "" + r, children: e, containerInfo: t, implementation: n };
}
function yd(e) {
  if (!e) return Nt;
  e = e._reactInternals;
  e: {
    if (Xt(e) !== e || e.tag !== 1) throw Error(b(170));
    var t = e;
    do {
      switch (t.tag) {
        case 3:
          t = t.stateNode.context;
          break e;
        case 1:
          if (ye(t.type)) {
            t = t.stateNode.__reactInternalMemoizedMergedChildContext;
            break e;
          }
      }
      t = t.return;
    } while (t !== null);
    throw Error(b(171));
  }
  if (e.tag === 1) {
    var n = e.type;
    if (ye(n)) return yc(e, n, t);
  }
  return t;
}
function xd(e, t, n, r, l, i, o, u, s) {
  return e = ga(n, r, !0, e, l, i, o, u, s), e.context = yd(null), n = e.current, r = de(), l = kt(n), i = Ze(r, l), i.callback = t ?? null, xt(n, i, l), e.current.lanes = l, wr(e, l, r), xe(e, r), e;
}
function Al(e, t, n, r) {
  var l = t.current, i = de(), o = kt(l);
  return n = yd(n), t.context === null ? t.context = n : t.pendingContext = n, t = Ze(i, o), t.payload = { element: e }, r = r === void 0 ? null : r, r !== null && (t.callback = r), e = xt(l, t, o), e !== null && (Be(e, l, o, i), Gr(e, l, o)), o;
}
function Cl(e) {
  if (e = e.current, !e.child) return null;
  switch (e.child.tag) {
    case 5:
      return e.child.stateNode;
    default:
      return e.child.stateNode;
  }
}
function Fs(e, t) {
  if (e = e.memoizedState, e !== null && e.dehydrated !== null) {
    var n = e.retryLane;
    e.retryLane = n !== 0 && n < t ? n : t;
  }
}
function va(e, t) {
  Fs(e, t), (e = e.alternate) && Fs(e, t);
}
function Pm() {
  return null;
}
var wd = typeof reportError == "function" ? reportError : function(e) {
  console.error(e);
};
function ya(e) {
  this._internalRoot = e;
}
Bl.prototype.render = ya.prototype.render = function(e) {
  var t = this._internalRoot;
  if (t === null) throw Error(b(409));
  Al(e, t, null, null);
};
Bl.prototype.unmount = ya.prototype.unmount = function() {
  var e = this._internalRoot;
  if (e !== null) {
    this._internalRoot = null;
    var t = e.containerInfo;
    Kt(function() {
      Al(null, e, null, null);
    }), t[tt] = null;
  }
};
function Bl(e) {
  this._internalRoot = e;
}
Bl.prototype.unstable_scheduleHydration = function(e) {
  if (e) {
    var t = Gu();
    e = { blockedOn: null, target: e, priority: t };
    for (var n = 0; n < ut.length && t !== 0 && t < ut[n].priority; n++) ;
    ut.splice(n, 0, e), n === 0 && Zu(e);
  }
};
function xa(e) {
  return !(!e || e.nodeType !== 1 && e.nodeType !== 9 && e.nodeType !== 11);
}
function Vl(e) {
  return !(!e || e.nodeType !== 1 && e.nodeType !== 9 && e.nodeType !== 11 && (e.nodeType !== 8 || e.nodeValue !== " react-mount-point-unstable "));
}
function $s() {
}
function Lm(e, t, n, r, l) {
  if (l) {
    if (typeof r == "function") {
      var i = r;
      r = function() {
        var c = Cl(o);
        i.call(c);
      };
    }
    var o = xd(t, r, e, 0, null, !1, !1, "", $s);
    return e._reactRootContainer = o, e[tt] = o.current, ur(e.nodeType === 8 ? e.parentNode : e), Kt(), o;
  }
  for (; l = e.lastChild; ) e.removeChild(l);
  if (typeof r == "function") {
    var u = r;
    r = function() {
      var c = Cl(s);
      u.call(c);
    };
  }
  var s = ga(e, 0, !1, null, null, !1, !1, "", $s);
  return e._reactRootContainer = s, e[tt] = s.current, ur(e.nodeType === 8 ? e.parentNode : e), Kt(function() {
    Al(t, s, n, r);
  }), s;
}
function Wl(e, t, n, r, l) {
  var i = n._reactRootContainer;
  if (i) {
    var o = i;
    if (typeof l == "function") {
      var u = l;
      l = function() {
        var s = Cl(o);
        u.call(s);
      };
    }
    Al(t, o, e, l);
  } else o = Lm(n, t, e, l, r);
  return Cl(o);
}
Xu = function(e) {
  switch (e.tag) {
    case 3:
      var t = e.stateNode;
      if (t.current.memoizedState.isDehydrated) {
        var n = Bn(t.pendingLanes);
        n !== 0 && (Fo(t, n | 1), xe(t, Y()), !(O & 6) && (jn = Y() + 500, _t()));
      }
      break;
    case 13:
      Kt(function() {
        var r = nt(e, 1);
        if (r !== null) {
          var l = de();
          Be(r, e, 1, l);
        }
      }), va(e, 1);
  }
};
$o = function(e) {
  if (e.tag === 13) {
    var t = nt(e, 134217728);
    if (t !== null) {
      var n = de();
      Be(t, e, 134217728, n);
    }
    va(e, 134217728);
  }
};
Ju = function(e) {
  if (e.tag === 13) {
    var t = kt(e), n = nt(e, t);
    if (n !== null) {
      var r = de();
      Be(n, e, t, r);
    }
    va(e, t);
  }
};
Gu = function() {
  return I;
};
qu = function(e, t) {
  var n = I;
  try {
    return I = e, t();
  } finally {
    I = n;
  }
};
Bi = function(e, t, n) {
  switch (t) {
    case "input":
      if (Oi(e, n), t = n.name, n.type === "radio" && t != null) {
        for (n = e; n.parentNode; ) n = n.parentNode;
        for (n = n.querySelectorAll("input[name=" + JSON.stringify("" + t) + '][type="radio"]'), t = 0; t < n.length; t++) {
          var r = n[t];
          if (r !== e && r.form === e.form) {
            var l = Ml(r);
            if (!l) throw Error(b(90));
            zu(r), Oi(r, l);
          }
        }
      }
      break;
    case "textarea":
      Lu(e, n);
      break;
    case "select":
      t = n.value, t != null && dn(e, !!n.multiple, t, !1);
  }
};
Fu = fa;
$u = Kt;
var Tm = { usingClientEntryPoint: !1, Events: [br, rn, Ml, Du, Iu, fa] }, $n = { findFiberByHostInstance: It, bundleType: 0, version: "18.3.1", rendererPackageName: "react-dom" }, Rm = { bundleType: $n.bundleType, version: $n.version, rendererPackageName: $n.rendererPackageName, rendererConfig: $n.rendererConfig, overrideHookState: null, overrideHookStateDeletePath: null, overrideHookStateRenamePath: null, overrideProps: null, overridePropsDeletePath: null, overridePropsRenamePath: null, setErrorHandler: null, setSuspenseHandler: null, scheduleUpdate: null, currentDispatcherRef: lt.ReactCurrentDispatcher, findHostInstanceByFiber: function(e) {
  return e = Bu(e), e === null ? null : e.stateNode;
}, findFiberByHostInstance: $n.findFiberByHostInstance || Pm, findHostInstancesForRefresh: null, scheduleRefresh: null, scheduleRoot: null, setRefreshHandler: null, getCurrentFiber: null, reconcilerVersion: "18.3.1-next-f1338f8080-20240426" };
if (typeof __REACT_DEVTOOLS_GLOBAL_HOOK__ < "u") {
  var Wr = __REACT_DEVTOOLS_GLOBAL_HOOK__;
  if (!Wr.isDisabled && Wr.supportsFiber) try {
    Pl = Wr.inject(Rm), Ke = Wr;
  } catch {
  }
}
Ne.__SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED = Tm;
Ne.createPortal = function(e, t) {
  var n = 2 < arguments.length && arguments[2] !== void 0 ? arguments[2] : null;
  if (!xa(t)) throw Error(b(200));
  return zm(e, t, null, n);
};
Ne.createRoot = function(e, t) {
  if (!xa(e)) throw Error(b(299));
  var n = !1, r = "", l = wd;
  return t != null && (t.unstable_strictMode === !0 && (n = !0), t.identifierPrefix !== void 0 && (r = t.identifierPrefix), t.onRecoverableError !== void 0 && (l = t.onRecoverableError)), t = ga(e, 1, !1, null, null, n, !1, r, l), e[tt] = t.current, ur(e.nodeType === 8 ? e.parentNode : e), new ya(t);
};
Ne.findDOMNode = function(e) {
  if (e == null) return null;
  if (e.nodeType === 1) return e;
  var t = e._reactInternals;
  if (t === void 0)
    throw typeof e.render == "function" ? Error(b(188)) : (e = Object.keys(e).join(","), Error(b(268, e)));
  return e = Bu(t), e = e === null ? null : e.stateNode, e;
};
Ne.flushSync = function(e) {
  return Kt(e);
};
Ne.hydrate = function(e, t, n) {
  if (!Vl(t)) throw Error(b(200));
  return Wl(null, e, t, !0, n);
};
Ne.hydrateRoot = function(e, t, n) {
  if (!xa(e)) throw Error(b(405));
  var r = n != null && n.hydratedSources || null, l = !1, i = "", o = wd;
  if (n != null && (n.unstable_strictMode === !0 && (l = !0), n.identifierPrefix !== void 0 && (i = n.identifierPrefix), n.onRecoverableError !== void 0 && (o = n.onRecoverableError)), t = xd(t, null, e, 1, n ?? null, l, !1, i, o), e[tt] = t.current, ur(e), r) for (e = 0; e < r.length; e++) n = r[e], l = n._getVersion, l = l(n._source), t.mutableSourceEagerHydrationData == null ? t.mutableSourceEagerHydrationData = [n, l] : t.mutableSourceEagerHydrationData.push(
    n,
    l
  );
  return new Bl(t);
};
Ne.render = function(e, t, n) {
  if (!Vl(t)) throw Error(b(200));
  return Wl(null, e, t, !1, n);
};
Ne.unmountComponentAtNode = function(e) {
  if (!Vl(e)) throw Error(b(40));
  return e._reactRootContainer ? (Kt(function() {
    Wl(null, null, e, !1, function() {
      e._reactRootContainer = null, e[tt] = null;
    });
  }), !0) : !1;
};
Ne.unstable_batchedUpdates = fa;
Ne.unstable_renderSubtreeIntoContainer = function(e, t, n, r) {
  if (!Vl(n)) throw Error(b(200));
  if (e == null || e._reactInternals === void 0) throw Error(b(38));
  return Wl(e, t, n, !1, r);
};
Ne.version = "18.3.1-next-f1338f8080-20240426";
function kd() {
  if (!(typeof __REACT_DEVTOOLS_GLOBAL_HOOK__ > "u" || typeof __REACT_DEVTOOLS_GLOBAL_HOOK__.checkDCE != "function"))
    try {
      __REACT_DEVTOOLS_GLOBAL_HOOK__.checkDCE(kd);
    } catch (e) {
      console.error(e);
    }
}
kd(), ku.exports = Ne;
var Mm = ku.exports, bd, Us = Mm;
bd = Us.createRoot, Us.hydrateRoot;
/**
 * @remix-run/router v1.23.4
 *
 * Copyright (c) Remix Software Inc.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE.md file in the root directory of this source tree.
 *
 * @license MIT
 */
function _l() {
  return _l = Object.assign ? Object.assign.bind() : function(e) {
    for (var t = 1; t < arguments.length; t++) {
      var n = arguments[t];
      for (var r in n) ({}).hasOwnProperty.call(n, r) && (e[r] = n[r]);
    }
    return e;
  }, _l.apply(null, arguments);
}
var pt;
(function(e) {
  e.Pop = "POP", e.Push = "PUSH", e.Replace = "REPLACE";
})(pt || (pt = {}));
function Om(e) {
  e === void 0 && (e = {});
  let {
    initialEntries: t = ["/"],
    initialIndex: n,
    v5Compat: r = !1
  } = e, l;
  l = t.map((h, y) => p(h, typeof h == "string" ? null : h.state, y === 0 ? "default" : void 0));
  let i = s(n ?? l.length - 1), o = pt.Pop, u = null;
  function s(h) {
    return Math.min(Math.max(h, 0), l.length - 1);
  }
  function c() {
    return l[i];
  }
  function p(h, y, x) {
    y === void 0 && (y = null);
    let N = Im(l ? c().pathname : "/", h, y, x);
    return wa(N.pathname.charAt(0) === "/", "relative pathnames are not supported in memory history: " + JSON.stringify(h)), N;
  }
  function d(h) {
    return typeof h == "string" ? h : bo(h);
  }
  return {
    get index() {
      return i;
    },
    get action() {
      return o;
    },
    get location() {
      return c();
    },
    createHref: d,
    createURL(h) {
      return new URL(d(h), "http://localhost");
    },
    encodeLocation(h) {
      let y = typeof h == "string" ? Jt(h) : h;
      return {
        pathname: y.pathname || "",
        search: y.search || "",
        hash: y.hash || ""
      };
    },
    push(h, y) {
      o = pt.Push;
      let x = p(h, y);
      i += 1, l.splice(i, l.length, x), r && u && u({
        action: o,
        location: x,
        delta: 1
      });
    },
    replace(h, y) {
      o = pt.Replace;
      let x = p(h, y);
      l[i] = x, r && u && u({
        action: o,
        location: x,
        delta: 0
      });
    },
    go(h) {
      o = pt.Pop;
      let y = s(i + h), x = l[y];
      i = y, u && u({
        action: o,
        location: x,
        delta: h
      });
    },
    listen(h) {
      return u = h, () => {
        u = null;
      };
    }
  };
}
function J(e, t) {
  if (e === !1 || e === null || typeof e > "u")
    throw new Error(t);
}
function wa(e, t) {
  if (!e) {
    typeof console < "u" && console.warn(t);
    try {
      throw new Error(t);
    } catch {
    }
  }
}
function Dm() {
  return Math.random().toString(36).substr(2, 8);
}
function Im(e, t, n, r) {
  return n === void 0 && (n = null), _l({
    pathname: typeof e == "string" ? e : e.pathname,
    search: "",
    hash: ""
  }, typeof t == "string" ? Jt(t) : t, {
    state: n,
    // TODO: This could be cleaned up.  push/replace should probably just take
    // full Locations now and avoid the need to run through this flow at all
    // But that's a pretty big refactor to the current test suite so going to
    // keep as is for the time being and just let any incoming keys take precedence
    key: t && t.key || r || Dm()
  });
}
function bo(e) {
  let {
    pathname: t = "/",
    search: n = "",
    hash: r = ""
  } = e;
  return n && n !== "?" && (t += n.charAt(0) === "?" ? n : "?" + n), r && r !== "#" && (t += r.charAt(0) === "#" ? r : "#" + r), t;
}
function Jt(e) {
  let t = {};
  if (e) {
    let n = e.indexOf("#");
    n >= 0 && (t.hash = e.substr(n), e = e.substr(0, n));
    let r = e.indexOf("?");
    r >= 0 && (t.search = e.substr(r), e = e.substr(0, r)), e && (t.pathname = e);
  }
  return t;
}
var As;
(function(e) {
  e.data = "data", e.deferred = "deferred", e.redirect = "redirect", e.error = "error";
})(As || (As = {}));
function Fm(e, t, n) {
  return n === void 0 && (n = "/"), $m(e, t, n);
}
function $m(e, t, n, r) {
  let l = typeof t == "string" ? Jt(t) : t, i = ka(l.pathname || "/", n);
  if (i == null)
    return null;
  let o = jd(e);
  Um(o);
  let u = null, s = qm(i);
  for (let c = 0; u == null && c < o.length; ++c)
    u = Xm(o[c], s);
  return u;
}
function jd(e, t, n, r) {
  t === void 0 && (t = []), n === void 0 && (n = []), r === void 0 && (r = "");
  let l = (i, o, u) => {
    let s = {
      relativePath: u === void 0 ? i.path || "" : u,
      caseSensitive: i.caseSensitive === !0,
      childrenIndex: o,
      route: i
    };
    s.relativePath.startsWith("/") && (J(s.relativePath.startsWith(r), 'Absolute route path "' + s.relativePath + '" nested under path ' + ('"' + r + '" is not valid. An absolute child route path ') + "must start with the combined path of all its parent routes."), s.relativePath = s.relativePath.slice(r.length));
    let c = jt([r, s.relativePath]), p = n.concat(s);
    i.children && i.children.length > 0 && (J(
      // Our types know better, but runtime JS may not!
      // @ts-expect-error
      i.index !== !0,
      "Index routes must not have child routes. Please remove " + ('all child routes from route path "' + c + '".')
    ), jd(i.children, t, p, c)), !(i.path == null && !i.index) && t.push({
      path: c,
      score: Km(c, i.index),
      routesMeta: p
    });
  };
  return e.forEach((i, o) => {
    var u;
    if (i.path === "" || !((u = i.path) != null && u.includes("?")))
      l(i, o);
    else
      for (let s of Sd(i.path))
        l(i, o, s);
  }), t;
}
function Sd(e) {
  let t = e.split("/");
  if (t.length === 0) return [];
  let [n, ...r] = t, l = n.endsWith("?"), i = n.replace(/\?$/, "");
  if (r.length === 0)
    return l ? [i, ""] : [i];
  let o = Sd(r.join("/")), u = [];
  return u.push(...o.map((s) => s === "" ? i : [i, s].join("/"))), l && u.push(...o), u.map((s) => e.startsWith("/") && s === "" ? "/" : s);
}
function Um(e) {
  e.sort((t, n) => t.score !== n.score ? n.score - t.score : Ym(t.routesMeta.map((r) => r.childrenIndex), n.routesMeta.map((r) => r.childrenIndex)));
}
const Am = /^:[\w-]+$/, Bm = 3, Vm = 2, Wm = 1, Hm = 10, Qm = -2, Bs = (e) => e === "*";
function Km(e, t) {
  let n = e.split("/"), r = n.length;
  return n.some(Bs) && (r += Qm), t && (r += Vm), n.filter((l) => !Bs(l)).reduce((l, i) => l + (Am.test(i) ? Bm : i === "" ? Wm : Hm), r);
}
function Ym(e, t) {
  return e.length === t.length && e.slice(0, -1).every((r, l) => r === t[l]) ? (
    // If two routes are siblings, we should try to match the earlier sibling
    // first. This allows people to have fine-grained control over the matching
    // behavior by simply putting routes with identical paths in the order they
    // want them tried.
    e[e.length - 1] - t[t.length - 1]
  ) : (
    // Otherwise, it doesn't really make sense to rank non-siblings by index,
    // so they sort equally.
    0
  );
}
function Xm(e, t, n) {
  let {
    routesMeta: r
  } = e, l = {}, i = "/", o = [];
  for (let u = 0; u < r.length; ++u) {
    let s = r[u], c = u === r.length - 1, p = i === "/" ? t : t.slice(i.length) || "/", d = Jm({
      path: s.relativePath,
      caseSensitive: s.caseSensitive,
      end: c
    }, p), m = s.route;
    if (!d)
      return null;
    Object.assign(l, d.params), o.push({
      // TODO: Can this as be avoided?
      params: l,
      pathname: jt([i, d.pathname]),
      pathnameBase: th(jt([i, d.pathnameBase])),
      route: m
    }), d.pathnameBase !== "/" && (i = jt([i, d.pathnameBase]));
  }
  return o;
}
function Jm(e, t) {
  typeof e == "string" && (e = {
    path: e,
    caseSensitive: !1,
    end: !0
  });
  let [n, r] = Gm(e.path, e.caseSensitive, e.end), l = t.match(n);
  if (!l) return null;
  let i = l[0], o = i.replace(/(.)\/+$/, "$1"), u = l.slice(1);
  return {
    params: r.reduce((c, p, d) => {
      let {
        paramName: m,
        isOptional: h
      } = p;
      if (m === "*") {
        let x = u[d] || "";
        o = i.slice(0, i.length - x.length).replace(/(.)\/+$/, "$1");
      }
      const y = u[d];
      return h && !y ? c[m] = void 0 : c[m] = (y || "").replace(/%2F/g, "/"), c;
    }, {}),
    pathname: i,
    pathnameBase: o,
    pattern: e
  };
}
function Gm(e, t, n) {
  t === void 0 && (t = !1), n === void 0 && (n = !0), wa(e === "*" || !e.endsWith("*") || e.endsWith("/*"), 'Route path "' + e + '" will be treated as if it were ' + ('"' + e.replace(/\*$/, "/*") + '" because the `*` character must ') + "always follow a `/` in the pattern. To get rid of this warning, " + ('please change the route path to "' + e.replace(/\*$/, "/*") + '".'));
  let r = [], l = "^" + e.replace(/\/*\*?$/, "").replace(/^\/*/, "/").replace(/[\\.*+^${}|()[\]]/g, "\\$&").replace(/\/:([\w-]+)(\?)?/g, (o, u, s) => (r.push({
    paramName: u,
    isOptional: s != null
  }), s ? "/?([^\\/]+)?" : "/([^\\/]+)"));
  return e.endsWith("*") ? (r.push({
    paramName: "*"
  }), l += e === "*" || e === "/*" ? "(.*)$" : "(?:\\/(.+)|\\/*)$") : n ? l += "\\/*$" : e !== "" && e !== "/" && (l += "(?:(?=\\/|$))"), [new RegExp(l, t ? void 0 : "i"), r];
}
function qm(e) {
  try {
    return e.split("/").map((t) => decodeURIComponent(t).replace(/\//g, "%2F")).join("/");
  } catch (t) {
    return wa(!1, 'The URL path "' + e + '" could not be decoded because it is is a malformed URL segment. This is probably due to a bad percent ' + ("encoding (" + t + ").")), e;
  }
}
function ka(e, t) {
  if (t === "/") return e;
  if (!e.toLowerCase().startsWith(t.toLowerCase()))
    return null;
  let n = t.endsWith("/") ? t.length - 1 : t.length, r = e.charAt(n);
  return r && r !== "/" ? null : e.slice(n) || "/";
}
function Zm(e, t) {
  t === void 0 && (t = "/");
  let {
    pathname: n,
    search: r = "",
    hash: l = ""
  } = typeof e == "string" ? Jt(e) : e, i;
  return n ? (n = Nd(n), n.startsWith("/") ? i = Vs(n.substring(1), "/") : i = Vs(n, t)) : i = t, {
    pathname: i,
    search: nh(r),
    hash: rh(l)
  };
}
function Vs(e, t) {
  let n = t.replace(/\/+$/, "").split("/");
  return e.split("/").forEach((l) => {
    l === ".." ? n.length > 1 && n.pop() : l !== "." && n.push(l);
  }), n.length > 1 ? n.join("/") : "/";
}
function ki(e, t, n, r) {
  return "Cannot include a '" + e + "' character in a manually specified " + ("`to." + t + "` field [" + JSON.stringify(r) + "].  Please separate it out to the ") + ("`to." + n + "` field. Alternatively you may provide the full path as ") + 'a string in <Link to="..."> and the router will parse it for you.';
}
function eh(e) {
  return e.filter((t, n) => n === 0 || t.route.path && t.route.path.length > 0);
}
function ba(e, t) {
  let n = eh(e);
  return t ? n.map((r, l) => l === n.length - 1 ? r.pathname : r.pathnameBase) : n.map((r) => r.pathnameBase);
}
function ja(e, t, n, r) {
  r === void 0 && (r = !1);
  let l;
  typeof e == "string" ? l = Jt(e) : (l = _l({}, e), J(!l.pathname || !l.pathname.includes("?"), ki("?", "pathname", "search", l)), J(!l.pathname || !l.pathname.includes("#"), ki("#", "pathname", "hash", l)), J(!l.search || !l.search.includes("#"), ki("#", "search", "hash", l)));
  let i = e === "" || l.pathname === "", o = i ? "/" : l.pathname, u;
  if (o == null)
    u = n;
  else {
    let d = t.length - 1;
    if (!r && o.startsWith("..")) {
      let m = o.split("/");
      for (; m[0] === ".."; )
        m.shift(), d -= 1;
      l.pathname = m.join("/");
    }
    u = d >= 0 ? t[d] : "/";
  }
  let s = Zm(l, u), c = o && o !== "/" && o.endsWith("/"), p = (i || o === ".") && n.endsWith("/");
  return !s.pathname.endsWith("/") && (c || p) && (s.pathname += "/"), s;
}
const Nd = (e) => e.replace(/\/\/+/g, "/"), jt = (e) => Nd(e.join("/")), th = (e) => e.replace(/\/+$/, "").replace(/^\/*/, "/"), nh = (e) => !e || e === "?" ? "" : e.startsWith("?") ? e : "?" + e, rh = (e) => !e || e === "#" ? "" : e.startsWith("#") ? e : "#" + e;
function lh(e) {
  return e != null && typeof e.status == "number" && typeof e.statusText == "string" && typeof e.internal == "boolean" && "data" in e;
}
const Ed = ["post", "put", "patch", "delete"];
new Set(Ed);
const ih = ["get", ...Ed];
new Set(ih);
/**
 * React Router v6.30.6
 *
 * Copyright (c) Remix Software Inc.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE.md file in the root directory of this source tree.
 *
 * @license MIT
 */
function yr() {
  return yr = Object.assign ? Object.assign.bind() : function(e) {
    for (var t = 1; t < arguments.length; t++) {
      var n = arguments[t];
      for (var r in n) ({}).hasOwnProperty.call(n, r) && (e[r] = n[r]);
    }
    return e;
  }, yr.apply(null, arguments);
}
const Sa = /* @__PURE__ */ k.createContext(null), oh = /* @__PURE__ */ k.createContext(null), zt = /* @__PURE__ */ k.createContext(null), Sr = /* @__PURE__ */ k.createContext(null), it = /* @__PURE__ */ k.createContext({
  outlet: null,
  matches: [],
  isDataRoute: !1
}), Cd = /* @__PURE__ */ k.createContext(null);
function ah(e, t) {
  let {
    relative: n
  } = t === void 0 ? {} : t;
  _n() || J(!1);
  let {
    basename: r,
    navigator: l
  } = k.useContext(zt), {
    hash: i,
    pathname: o,
    search: u
  } = Pd(e, {
    relative: n
  }), s = o;
  return r !== "/" && (s = o === "/" ? r : jt([r, o])), l.createHref({
    pathname: s,
    search: u,
    hash: i
  });
}
function _n() {
  return k.useContext(Sr) != null;
}
function zn() {
  return _n() || J(!1), k.useContext(Sr).location;
}
function sh() {
  return k.useContext(Sr).navigationType;
}
function _d(e) {
  k.useContext(zt).static || k.useLayoutEffect(e);
}
function Nr() {
  let {
    isDataRoute: e
  } = k.useContext(it);
  return e ? kh() : uh();
}
function uh() {
  _n() || J(!1);
  let e = k.useContext(Sa), {
    basename: t,
    future: n,
    navigator: r
  } = k.useContext(zt), {
    matches: l
  } = k.useContext(it), {
    pathname: i
  } = zn(), o = JSON.stringify(ba(l, n.v7_relativeSplatPath)), u = k.useRef(!1);
  return _d(() => {
    u.current = !0;
  }), k.useCallback(function(c, p) {
    if (p === void 0 && (p = {}), !u.current) return;
    if (typeof c == "number") {
      r.go(c);
      return;
    }
    let d = ja(c, JSON.parse(o), i, p.relative === "path");
    e == null && t !== "/" && (d.pathname = d.pathname === "/" ? t : jt([t, d.pathname])), (p.replace ? r.replace : r.push)(d, p.state, p);
  }, [t, r, o, i, e]);
}
function zd() {
  let {
    matches: e
  } = k.useContext(it), t = e[e.length - 1];
  return t ? t.params : {};
}
function Pd(e, t) {
  let {
    relative: n
  } = t === void 0 ? {} : t, {
    future: r
  } = k.useContext(zt), {
    matches: l
  } = k.useContext(it), {
    pathname: i
  } = zn(), o = JSON.stringify(ba(l, r.v7_relativeSplatPath));
  return k.useMemo(() => ja(e, JSON.parse(o), i, n === "path"), [e, o, i, n]);
}
function ch(e, t) {
  return dh(e, t);
}
function dh(e, t, n, r) {
  _n() || J(!1);
  let {
    navigator: l
  } = k.useContext(zt), {
    matches: i
  } = k.useContext(it), o = i[i.length - 1], u = o ? o.params : {};
  o && o.pathname;
  let s = o ? o.pathnameBase : "/";
  o && o.route;
  let c = zn(), p;
  if (t) {
    var d;
    let N = typeof t == "string" ? Jt(t) : t;
    s === "/" || (d = N.pathname) != null && d.startsWith(s) || J(!1), p = N;
  } else
    p = c;
  let m = p.pathname || "/", h = m;
  if (s !== "/") {
    let N = s.replace(/^\//, "").split("/");
    h = "/" + m.replace(/^\//, "").split("/").slice(N.length).join("/");
  }
  let y = Fm(e, {
    pathname: h
  }), x = gh(y && y.map((N) => Object.assign({}, N, {
    params: Object.assign({}, u, N.params),
    pathname: jt([
      s,
      // Re-encode pathnames that were decoded inside matchRoutes
      l.encodeLocation ? l.encodeLocation(N.pathname).pathname : N.pathname
    ]),
    pathnameBase: N.pathnameBase === "/" ? s : jt([
      s,
      // Re-encode pathnames that were decoded inside matchRoutes
      l.encodeLocation ? l.encodeLocation(N.pathnameBase).pathname : N.pathnameBase
    ])
  })), i, n, r);
  return t && x ? /* @__PURE__ */ k.createElement(Sr.Provider, {
    value: {
      location: yr({
        pathname: "/",
        search: "",
        hash: "",
        state: null,
        key: "default"
      }, p),
      navigationType: pt.Pop
    }
  }, x) : x;
}
function fh() {
  let e = wh(), t = lh(e) ? e.status + " " + e.statusText : e instanceof Error ? e.message : JSON.stringify(e), n = e instanceof Error ? e.stack : null, l = {
    padding: "0.5rem",
    backgroundColor: "rgba(200,200,200, 0.5)"
  };
  return /* @__PURE__ */ k.createElement(k.Fragment, null, /* @__PURE__ */ k.createElement("h2", null, "Unexpected Application Error!"), /* @__PURE__ */ k.createElement("h3", {
    style: {
      fontStyle: "italic"
    }
  }, t), n ? /* @__PURE__ */ k.createElement("pre", {
    style: l
  }, n) : null, null);
}
const ph = /* @__PURE__ */ k.createElement(fh, null);
class mh extends k.Component {
  constructor(t) {
    super(t), this.state = {
      location: t.location,
      revalidation: t.revalidation,
      error: t.error
    };
  }
  static getDerivedStateFromError(t) {
    return {
      error: t
    };
  }
  static getDerivedStateFromProps(t, n) {
    return n.location !== t.location || n.revalidation !== "idle" && t.revalidation === "idle" ? {
      error: t.error,
      location: t.location,
      revalidation: t.revalidation
    } : {
      error: t.error !== void 0 ? t.error : n.error,
      location: n.location,
      revalidation: t.revalidation || n.revalidation
    };
  }
  componentDidCatch(t, n) {
    console.error("React Router caught the following error during render", t, n);
  }
  render() {
    return this.state.error !== void 0 ? /* @__PURE__ */ k.createElement(it.Provider, {
      value: this.props.routeContext
    }, /* @__PURE__ */ k.createElement(Cd.Provider, {
      value: this.state.error,
      children: this.props.component
    })) : this.props.children;
  }
}
function hh(e) {
  let {
    routeContext: t,
    match: n,
    children: r
  } = e, l = k.useContext(Sa);
  return l && l.static && l.staticContext && (n.route.errorElement || n.route.ErrorBoundary) && (l.staticContext._deepestRenderedBoundaryId = n.route.id), /* @__PURE__ */ k.createElement(it.Provider, {
    value: t
  }, r);
}
function gh(e, t, n, r) {
  var l;
  if (t === void 0 && (t = []), n === void 0 && (n = null), r === void 0 && (r = null), e == null) {
    var i;
    if (!n)
      return null;
    if (n.errors)
      e = n.matches;
    else if ((i = r) != null && i.v7_partialHydration && t.length === 0 && !n.initialized && n.matches.length > 0)
      e = n.matches;
    else
      return null;
  }
  let o = e, u = (l = n) == null ? void 0 : l.errors;
  if (u != null) {
    let p = o.findIndex((d) => d.route.id && (u == null ? void 0 : u[d.route.id]) !== void 0);
    p >= 0 || J(!1), o = o.slice(0, Math.min(o.length, p + 1));
  }
  let s = !1, c = -1;
  if (n && r && r.v7_partialHydration)
    for (let p = 0; p < o.length; p++) {
      let d = o[p];
      if ((d.route.HydrateFallback || d.route.hydrateFallbackElement) && (c = p), d.route.id) {
        let {
          loaderData: m,
          errors: h
        } = n, y = d.route.loader && m[d.route.id] === void 0 && (!h || h[d.route.id] === void 0);
        if (d.route.lazy || y) {
          s = !0, c >= 0 ? o = o.slice(0, c + 1) : o = [o[0]];
          break;
        }
      }
    }
  return o.reduceRight((p, d, m) => {
    let h, y = !1, x = null, N = null;
    n && (h = u && d.route.id ? u[d.route.id] : void 0, x = d.route.errorElement || ph, s && (c < 0 && m === 0 ? (bh("route-fallback"), y = !0, N = null) : c === m && (y = !0, N = d.route.hydrateFallbackElement || null)));
    let g = t.concat(o.slice(0, m + 1)), f = () => {
      let v;
      return h ? v = x : y ? v = N : d.route.Component ? v = /* @__PURE__ */ k.createElement(d.route.Component, null) : d.route.element ? v = d.route.element : v = p, /* @__PURE__ */ k.createElement(hh, {
        match: d,
        routeContext: {
          outlet: p,
          matches: g,
          isDataRoute: n != null
        },
        children: v
      });
    };
    return n && (d.route.ErrorBoundary || d.route.errorElement || m === 0) ? /* @__PURE__ */ k.createElement(mh, {
      location: n.location,
      revalidation: n.revalidation,
      component: x,
      error: h,
      children: f(),
      routeContext: {
        outlet: null,
        matches: g,
        isDataRoute: !0
      }
    }) : f();
  }, null);
}
var Ld = /* @__PURE__ */ function(e) {
  return e.UseBlocker = "useBlocker", e.UseRevalidator = "useRevalidator", e.UseNavigateStable = "useNavigate", e;
}(Ld || {}), Td = /* @__PURE__ */ function(e) {
  return e.UseBlocker = "useBlocker", e.UseLoaderData = "useLoaderData", e.UseActionData = "useActionData", e.UseRouteError = "useRouteError", e.UseNavigation = "useNavigation", e.UseRouteLoaderData = "useRouteLoaderData", e.UseMatches = "useMatches", e.UseRevalidator = "useRevalidator", e.UseNavigateStable = "useNavigate", e.UseRouteId = "useRouteId", e;
}(Td || {});
function vh(e) {
  let t = k.useContext(Sa);
  return t || J(!1), t;
}
function yh(e) {
  let t = k.useContext(oh);
  return t || J(!1), t;
}
function xh(e) {
  let t = k.useContext(it);
  return t || J(!1), t;
}
function Rd(e) {
  let t = xh(), n = t.matches[t.matches.length - 1];
  return n.route.id || J(!1), n.route.id;
}
function wh() {
  var e;
  let t = k.useContext(Cd), n = yh(), r = Rd();
  return t !== void 0 ? t : (e = n.errors) == null ? void 0 : e[r];
}
function kh() {
  let {
    router: e
  } = vh(Ld.UseNavigateStable), t = Rd(Td.UseNavigateStable), n = k.useRef(!1);
  return _d(() => {
    n.current = !0;
  }), k.useCallback(function(l, i) {
    i === void 0 && (i = {}), n.current && (typeof l == "number" ? e.navigate(l) : e.navigate(l, yr({
      fromRouteId: t
    }, i)));
  }, [e, t]);
}
const Ws = {};
function bh(e, t, n) {
  Ws[e] || (Ws[e] = !0);
}
function jh(e, t) {
  e == null || e.v7_startTransition, e == null || e.v7_relativeSplatPath;
}
const Sh = "startTransition", Hs = jf[Sh];
function Nh(e) {
  let {
    basename: t,
    children: n,
    initialEntries: r,
    initialIndex: l,
    future: i
  } = e, o = k.useRef();
  o.current == null && (o.current = Om({
    initialEntries: r,
    initialIndex: l,
    v5Compat: !0
  }));
  let u = o.current, [s, c] = k.useState({
    action: u.action,
    location: u.location
  }), {
    v7_startTransition: p
  } = i || {}, d = k.useCallback((m) => {
    p && Hs ? Hs(() => c(m)) : c(m);
  }, [c, p]);
  return k.useLayoutEffect(() => u.listen(d), [u, d]), k.useEffect(() => jh(i), [i]), /* @__PURE__ */ k.createElement(Eh, {
    basename: t,
    children: n,
    location: s.location,
    navigationType: s.action,
    navigator: u,
    future: i
  });
}
function Qs(e) {
  let {
    to: t,
    replace: n,
    state: r,
    relative: l
  } = e;
  _n() || J(!1);
  let {
    future: i,
    static: o
  } = k.useContext(zt), {
    matches: u
  } = k.useContext(it), {
    pathname: s
  } = zn(), c = Nr(), p = ja(t, ba(u, i.v7_relativeSplatPath), s, l === "path"), d = JSON.stringify(p);
  return k.useEffect(() => c(JSON.parse(d), {
    replace: n,
    state: r,
    relative: l
  }), [c, d, l, n, r]), null;
}
function Wn(e) {
  J(!1);
}
function Eh(e) {
  let {
    basename: t = "/",
    children: n = null,
    location: r,
    navigationType: l = pt.Pop,
    navigator: i,
    static: o = !1,
    future: u
  } = e;
  _n() && J(!1);
  let s = t.replace(/^\/*/, "/"), c = k.useMemo(() => ({
    basename: s,
    navigator: i,
    static: o,
    future: yr({
      v7_relativeSplatPath: !1
    }, u)
  }), [s, u, i, o]);
  typeof r == "string" && (r = Jt(r));
  let {
    pathname: p = "/",
    search: d = "",
    hash: m = "",
    state: h = null,
    key: y = "default"
  } = r, x = k.useMemo(() => {
    let N = ka(p, s);
    return N == null ? null : {
      location: {
        pathname: N,
        search: d,
        hash: m,
        state: h,
        key: y
      },
      navigationType: l
    };
  }, [s, p, d, m, h, y, l]);
  return x == null ? null : /* @__PURE__ */ k.createElement(zt.Provider, {
    value: c
  }, /* @__PURE__ */ k.createElement(Sr.Provider, {
    children: n,
    value: x
  }));
}
function Ch(e) {
  let {
    children: t,
    location: n
  } = e;
  return ch(jo(t), n);
}
new Promise(() => {
});
function jo(e, t) {
  t === void 0 && (t = []);
  let n = [];
  return k.Children.forEach(e, (r, l) => {
    if (!/* @__PURE__ */ k.isValidElement(r))
      return;
    let i = [...t, l];
    if (r.type === k.Fragment) {
      n.push.apply(n, jo(r.props.children, i));
      return;
    }
    r.type !== Wn && J(!1), !r.props.index || !r.props.children || J(!1);
    let o = {
      id: r.props.id || i.join("-"),
      caseSensitive: r.props.caseSensitive,
      element: r.props.element,
      Component: r.props.Component,
      index: r.props.index,
      path: r.props.path,
      loader: r.props.loader,
      action: r.props.action,
      errorElement: r.props.errorElement,
      ErrorBoundary: r.props.ErrorBoundary,
      hasErrorBoundary: r.props.ErrorBoundary != null || r.props.errorElement != null,
      shouldRevalidate: r.props.shouldRevalidate,
      handle: r.props.handle,
      lazy: r.props.lazy
    };
    r.props.children && (o.children = jo(r.props.children, i)), n.push(o);
  }), n;
}
/**
 * React Router DOM v6.30.6
 *
 * Copyright (c) Remix Software Inc.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE.md file in the root directory of this source tree.
 *
 * @license MIT
 */
function So() {
  return So = Object.assign ? Object.assign.bind() : function(e) {
    for (var t = 1; t < arguments.length; t++) {
      var n = arguments[t];
      for (var r in n) ({}).hasOwnProperty.call(n, r) && (e[r] = n[r]);
    }
    return e;
  }, So.apply(null, arguments);
}
function _h(e, t) {
  if (e == null) return {};
  var n = {};
  for (var r in e) if ({}.hasOwnProperty.call(e, r)) {
    if (t.indexOf(r) !== -1) continue;
    n[r] = e[r];
  }
  return n;
}
function zh(e) {
  return !!(e.metaKey || e.altKey || e.ctrlKey || e.shiftKey);
}
function Ph(e, t) {
  return e.button === 0 && // Ignore everything but left clicks
  (!t || t === "_self") && // Let browser handle "target=_blank" etc.
  !zh(e);
}
const Lh = ["onClick", "relative", "reloadDocument", "replace", "state", "target", "to", "preventScrollReset", "viewTransition"], Th = "6";
try {
  window.__reactRouterVersion = Th;
} catch {
}
const Rh = typeof window < "u" && typeof window.document < "u" && typeof window.document.createElement < "u", Mh = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i, Oh = /* @__PURE__ */ k.forwardRef(function(t, n) {
  let {
    onClick: r,
    relative: l,
    reloadDocument: i,
    replace: o,
    state: u,
    target: s,
    to: c,
    preventScrollReset: p,
    viewTransition: d
  } = t, m = _h(t, Lh), {
    basename: h
  } = k.useContext(zt), y, x = !1;
  if (typeof c == "string" && Mh.test(c) && (y = c, Rh))
    try {
      let v = new URL(window.location.href), w = c.startsWith("//") ? new URL(v.protocol + c) : new URL(c), j = ka(w.pathname, h);
      w.origin === v.origin && j != null ? c = j + w.search + w.hash : x = !0;
    } catch {
    }
  let N = ah(c, {
    relative: l
  }), g = Dh(c, {
    replace: o,
    state: u,
    target: s,
    preventScrollReset: p,
    relative: l,
    viewTransition: d
  });
  function f(v) {
    r && r(v), v.defaultPrevented || g(v);
  }
  return (
    // eslint-disable-next-line jsx-a11y/anchor-has-content
    /* @__PURE__ */ k.createElement("a", So({}, m, {
      href: y || N,
      onClick: x || i ? r : f,
      ref: n,
      target: s
    }))
  );
});
var Ks;
(function(e) {
  e.UseScrollRestoration = "useScrollRestoration", e.UseSubmit = "useSubmit", e.UseSubmitFetcher = "useSubmitFetcher", e.UseFetcher = "useFetcher", e.useViewTransitionState = "useViewTransitionState";
})(Ks || (Ks = {}));
var Ys;
(function(e) {
  e.UseFetcher = "useFetcher", e.UseFetchers = "useFetchers", e.UseScrollRestoration = "useScrollRestoration";
})(Ys || (Ys = {}));
function Dh(e, t) {
  let {
    target: n,
    replace: r,
    state: l,
    preventScrollReset: i,
    relative: o,
    viewTransition: u
  } = t === void 0 ? {} : t, s = Nr(), c = zn(), p = Pd(e, {
    relative: o
  });
  return k.useCallback((d) => {
    if (Ph(d, n)) {
      d.preventDefault();
      let m = r !== void 0 ? r : bo(c) === bo(p);
      s(e, {
        replace: m,
        state: l,
        preventScrollReset: i,
        relative: o,
        viewTransition: u
      });
    }
  }, [c, s, p, r, l, n, e, i, o, u]);
}
/**
 * @license lucide-react v0.454.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */
const Ih = (e) => e.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase(), Md = (...e) => e.filter((t, n, r) => !!t && t.trim() !== "" && r.indexOf(t) === n).join(" ").trim();
/**
 * @license lucide-react v0.454.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */
var Fh = {
  xmlns: "http://www.w3.org/2000/svg",
  width: 24,
  height: 24,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round"
};
/**
 * @license lucide-react v0.454.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */
const $h = k.forwardRef(
  ({
    color: e = "currentColor",
    size: t = 24,
    strokeWidth: n = 2,
    absoluteStrokeWidth: r,
    className: l = "",
    children: i,
    iconNode: o,
    ...u
  }, s) => k.createElement(
    "svg",
    {
      ref: s,
      ...Fh,
      width: t,
      height: t,
      stroke: e,
      strokeWidth: r ? Number(n) * 24 / Number(t) : n,
      className: Md("lucide", l),
      ...u
    },
    [
      ...o.map(([c, p]) => k.createElement(c, p)),
      ...Array.isArray(i) ? i : [i]
    ]
  )
);
/**
 * @license lucide-react v0.454.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */
const D = (e, t) => {
  const n = k.forwardRef(
    ({ className: r, ...l }, i) => k.createElement($h, {
      ref: i,
      iconNode: t,
      className: Md(`lucide-${Ih(e)}`, r),
      ...l
    })
  );
  return n.displayName = `${e}`, n;
};
/**
 * @license lucide-react v0.454.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */
const Uh = D("ArrowDown", [
  ["path", { d: "M12 5v14", key: "s699le" }],
  ["path", { d: "m19 12-7 7-7-7", key: "1idqje" }]
]);
/**
 * @license lucide-react v0.454.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */
const Na = D("ArrowLeft", [
  ["path", { d: "m12 19-7-7 7-7", key: "1l729n" }],
  ["path", { d: "M19 12H5", key: "x3x0zl" }]
]);
/**
 * @license lucide-react v0.454.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */
const Ea = D("ArrowRight", [
  ["path", { d: "M5 12h14", key: "1ays0h" }],
  ["path", { d: "m12 5 7 7-7 7", key: "xquz4c" }]
]);
/**
 * @license lucide-react v0.454.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */
const Ah = D("ArrowUp", [
  ["path", { d: "m5 12 7-7 7 7", key: "hav0vg" }],
  ["path", { d: "M12 19V5", key: "x0mq9r" }]
]);
/**
 * @license lucide-react v0.454.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */
const Bh = D("Ban", [
  ["circle", { cx: "12", cy: "12", r: "10", key: "1mglay" }],
  ["path", { d: "m4.9 4.9 14.2 14.2", key: "1m5liu" }]
]);
/**
 * @license lucide-react v0.454.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */
const Xs = D("Briefcase", [
  ["path", { d: "M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16", key: "jecpp" }],
  ["rect", { width: "20", height: "14", x: "2", y: "6", rx: "2", key: "i6l2r4" }]
]);
/**
 * @license lucide-react v0.454.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */
const Vh = D("Check", [["path", { d: "M20 6 9 17l-5-5", key: "1gmf2c" }]]);
/**
 * @license lucide-react v0.454.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */
const Wh = D("CircleAlert", [
  ["circle", { cx: "12", cy: "12", r: "10", key: "1mglay" }],
  ["line", { x1: "12", x2: "12", y1: "8", y2: "12", key: "1pkeuh" }],
  ["line", { x1: "12", x2: "12.01", y1: "16", y2: "16", key: "4dfq90" }]
]);
/**
 * @license lucide-react v0.454.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */
const Ca = D("CircleCheck", [
  ["circle", { cx: "12", cy: "12", r: "10", key: "1mglay" }],
  ["path", { d: "m9 12 2 2 4-4", key: "dzmm74" }]
]);
/**
 * @license lucide-react v0.454.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */
const Hh = D("CircleDashed", [
  ["path", { d: "M10.1 2.182a10 10 0 0 1 3.8 0", key: "5ilxe3" }],
  ["path", { d: "M13.9 21.818a10 10 0 0 1-3.8 0", key: "11zvb9" }],
  ["path", { d: "M17.609 3.721a10 10 0 0 1 2.69 2.7", key: "1iw5b2" }],
  ["path", { d: "M2.182 13.9a10 10 0 0 1 0-3.8", key: "c0bmvh" }],
  ["path", { d: "M20.279 17.609a10 10 0 0 1-2.7 2.69", key: "1ruxm7" }],
  ["path", { d: "M21.818 10.1a10 10 0 0 1 0 3.8", key: "qkgqxc" }],
  ["path", { d: "M3.721 6.391a10 10 0 0 1 2.7-2.69", key: "1mcia2" }],
  ["path", { d: "M6.391 20.279a10 10 0 0 1-2.69-2.7", key: "1fvljs" }]
]);
/**
 * @license lucide-react v0.454.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */
const Od = D("CloudUpload", [
  ["path", { d: "M12 13v8", key: "1l5pq0" }],
  ["path", { d: "M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242", key: "1pljnt" }],
  ["path", { d: "m8 17 4-4 4 4", key: "1quai1" }]
]);
/**
 * @license lucide-react v0.454.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */
const Bt = D("Download", [
  ["path", { d: "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4", key: "ih7n3h" }],
  ["polyline", { points: "7 10 12 15 17 10", key: "2ggqvy" }],
  ["line", { x1: "12", x2: "12", y1: "15", y2: "3", key: "1vk2je" }]
]);
/**
 * @license lucide-react v0.454.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */
const Qh = D("FilePen", [
  ["path", { d: "M12.5 22H18a2 2 0 0 0 2-2V7l-5-5H6a2 2 0 0 0-2 2v9.5", key: "1couwa" }],
  ["path", { d: "M14 2v4a2 2 0 0 0 2 2h4", key: "tnqrlb" }],
  [
    "path",
    {
      d: "M13.378 15.626a1 1 0 1 0-3.004-3.004l-5.01 5.012a2 2 0 0 0-.506.854l-.837 2.87a.5.5 0 0 0 .62.62l2.87-.837a2 2 0 0 0 .854-.506z",
      key: "1y4qbx"
    }
  ]
]);
/**
 * @license lucide-react v0.454.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */
const Dd = D("FileSearch", [
  ["path", { d: "M14 2v4a2 2 0 0 0 2 2h4", key: "tnqrlb" }],
  [
    "path",
    { d: "M4.268 21a2 2 0 0 0 1.727 1H18a2 2 0 0 0 2-2V7l-5-5H6a2 2 0 0 0-2 2v3", key: "ms7g94" }
  ],
  ["path", { d: "m9 18-1.5-1.5", key: "1j6qii" }],
  ["circle", { cx: "5", cy: "14", r: "3", key: "ufru5t" }]
]);
/**
 * @license lucide-react v0.454.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */
const er = D("FileText", [
  ["path", { d: "M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z", key: "1rqfz7" }],
  ["path", { d: "M14 2v4a2 2 0 0 0 2 2h4", key: "tnqrlb" }],
  ["path", { d: "M10 9H8", key: "b1mrlr" }],
  ["path", { d: "M16 13H8", key: "t4e002" }],
  ["path", { d: "M16 17H8", key: "z1uh3a" }]
]);
/**
 * @license lucide-react v0.454.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */
const bi = D("FileUp", [
  ["path", { d: "M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z", key: "1rqfz7" }],
  ["path", { d: "M14 2v4a2 2 0 0 0 2 2h4", key: "tnqrlb" }],
  ["path", { d: "M12 12v6", key: "3ahymv" }],
  ["path", { d: "m15 15-3-3-3 3", key: "15xj92" }]
]);
/**
 * @license lucide-react v0.454.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */
const Kh = D("FolderOpen", [
  [
    "path",
    {
      d: "m6 14 1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2",
      key: "usdka0"
    }
  ]
]);
/**
 * @license lucide-react v0.454.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */
const Yh = D("Gauge", [
  ["path", { d: "m12 14 4-4", key: "9kzdfg" }],
  ["path", { d: "M3.34 19a10 10 0 1 1 17.32 0", key: "19p75a" }]
]);
/**
 * @license lucide-react v0.454.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */
const Xh = D("Layers", [
  [
    "path",
    {
      d: "m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z",
      key: "8b97xw"
    }
  ],
  ["path", { d: "m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65", key: "dd6zsq" }],
  ["path", { d: "m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65", key: "ep9fru" }]
]);
/**
 * @license lucide-react v0.454.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */
const Jh = D("LayoutTemplate", [
  ["rect", { width: "18", height: "7", x: "3", y: "3", rx: "1", key: "f1a2em" }],
  ["rect", { width: "9", height: "7", x: "3", y: "14", rx: "1", key: "jqznyg" }],
  ["rect", { width: "5", height: "7", x: "16", y: "14", rx: "1", key: "q5h2i8" }]
]);
/**
 * @license lucide-react v0.454.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */
const Id = D("LoaderCircle", [
  ["path", { d: "M21 12a9 9 0 1 1-6.219-8.56", key: "13zald" }]
]);
/**
 * @license lucide-react v0.454.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */
const Js = D("Maximize2", [
  ["polyline", { points: "15 3 21 3 21 9", key: "mznyad" }],
  ["polyline", { points: "9 21 3 21 3 15", key: "1avn1i" }],
  ["line", { x1: "21", x2: "14", y1: "3", y2: "10", key: "ota7mn" }],
  ["line", { x1: "3", x2: "10", y1: "21", y2: "14", key: "1atl0r" }]
]);
/**
 * @license lucide-react v0.454.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */
const Gh = D("Minimize2", [
  ["polyline", { points: "4 14 10 14 10 20", key: "11kfnr" }],
  ["polyline", { points: "20 10 14 10 14 4", key: "rlmsce" }],
  ["line", { x1: "14", x2: "21", y1: "10", y2: "3", key: "o5lafz" }],
  ["line", { x1: "3", x2: "10", y1: "21", y2: "14", key: "1atl0r" }]
]);
/**
 * @license lucide-react v0.454.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */
const Fd = D("Plus", [
  ["path", { d: "M5 12h14", key: "1ays0h" }],
  ["path", { d: "M12 5v14", key: "s699le" }]
]);
/**
 * @license lucide-react v0.454.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */
const _a = D("ShieldCheck", [
  [
    "path",
    {
      d: "M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z",
      key: "oel41y"
    }
  ],
  ["path", { d: "m9 12 2 2 4-4", key: "dzmm74" }]
]);
/**
 * @license lucide-react v0.454.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */
const we = D("Sparkles", [
  [
    "path",
    {
      d: "M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z",
      key: "4pj2yx"
    }
  ],
  ["path", { d: "M20 3v4", key: "1olli1" }],
  ["path", { d: "M22 5h-4", key: "1gvqau" }],
  ["path", { d: "M4 17v2", key: "vumght" }],
  ["path", { d: "M5 18H3", key: "zchphs" }]
]);
/**
 * @license lucide-react v0.454.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */
const qh = D("SquareSplitHorizontal", [
  ["path", { d: "M8 19H5c-1 0-2-1-2-2V7c0-1 1-2 2-2h3", key: "lubmu8" }],
  ["path", { d: "M16 5h3c1 0 2 1 2 2v10c0 1-1 2-2 2h-3", key: "1ag34g" }],
  ["line", { x1: "12", x2: "12", y1: "4", y2: "20", key: "1tx1rr" }]
]);
/**
 * @license lucide-react v0.454.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */
const Zh = D("Target", [
  ["circle", { cx: "12", cy: "12", r: "10", key: "1mglay" }],
  ["circle", { cx: "12", cy: "12", r: "6", key: "1vlfrh" }],
  ["circle", { cx: "12", cy: "12", r: "2", key: "1c9p78" }]
]);
/**
 * @license lucide-react v0.454.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */
const $d = D("Trash2", [
  ["path", { d: "M3 6h18", key: "d0wm0j" }],
  ["path", { d: "M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6", key: "4alrt4" }],
  ["path", { d: "M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2", key: "v07s0e" }],
  ["line", { x1: "10", x2: "10", y1: "11", y2: "17", key: "1uufr5" }],
  ["line", { x1: "14", x2: "14", y1: "11", y2: "17", key: "xtxkd" }]
]);
/**
 * @license lucide-react v0.454.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */
const Ud = D("TriangleAlert", [
  [
    "path",
    {
      d: "m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3",
      key: "wmoenq"
    }
  ],
  ["path", { d: "M12 9v4", key: "juzpu7" }],
  ["path", { d: "M12 17h.01", key: "p32p05" }]
]);
/**
 * @license lucide-react v0.454.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */
const Ad = D("WandSparkles", [
  [
    "path",
    {
      d: "m21.64 3.64-1.28-1.28a1.21 1.21 0 0 0-1.72 0L2.36 18.64a1.21 1.21 0 0 0 0 1.72l1.28 1.28a1.2 1.2 0 0 0 1.72 0L21.64 5.36a1.2 1.2 0 0 0 0-1.72",
      key: "ul74o6"
    }
  ],
  ["path", { d: "m14 7 3 3", key: "1r5n42" }],
  ["path", { d: "M5 6v4", key: "ilb8ba" }],
  ["path", { d: "M19 14v4", key: "blhpug" }],
  ["path", { d: "M10 2v2", key: "7u0qdc" }],
  ["path", { d: "M7 8H3", key: "zfb6yr" }],
  ["path", { d: "M21 16h-4", key: "1cnmox" }],
  ["path", { d: "M11 3H9", key: "1obp7u" }]
]);
/**
 * @license lucide-react v0.454.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */
const Bd = D("X", [
  ["path", { d: "M18 6 6 18", key: "1bl5f8" }],
  ["path", { d: "m6 6 12 12", key: "d8bk6v" }]
]);
let za = "", Vd = () => null;
function e0(e) {
  za = e.baseUrl.replace(/\/$/, ""), Vd = e.getToken;
}
function Wd() {
  const e = Vd();
  return e ? { Authorization: `Bearer ${e}` } : {};
}
class Hd extends Error {
  constructor(n, r) {
    super(r);
    La(this, "status");
    this.status = n;
  }
}
async function ae(e, t) {
  const n = await fetch(`${za}${e}`, {
    ...t,
    headers: {
      ...(t == null ? void 0 : t.body) instanceof FormData ? {} : { "Content-Type": "application/json" },
      ...Wd()
    }
  });
  if (!n.ok) {
    let r = n.statusText;
    try {
      r = (await n.json()).detail || r;
    } catch {
    }
    throw new Hd(n.status, r);
  }
  if (n.status !== 204)
    return n.json();
}
const K = {
  getConfig: () => ae("/api/config"),
  createSession: () => ae("/api/sessions", { method: "POST" }),
  createDemoSession: () => ae("/api/sessions/demo", { method: "POST" }),
  listSessions: () => ae("/api/sessions"),
  getSession: (e) => ae(`/api/sessions/${e}`),
  deleteSession: (e) => ae(`/api/sessions/${e}`, { method: "DELETE" }),
  uploadResume: (e, t) => {
    const n = new FormData();
    return n.append("file", t), ae(`/api/sessions/${e}/resume`, { method: "POST", body: n });
  },
  setJdText: (e, t) => ae(`/api/sessions/${e}/jd/text`, { method: "POST", body: JSON.stringify({ text: t }) }),
  uploadJd: (e, t) => {
    const n = new FormData();
    return n.append("file", t), ae(`/api/sessions/${e}/jd/upload`, { method: "POST", body: n });
  },
  runAnalysis: (e) => ae(`/api/sessions/${e}/analyze`, { method: "POST" }),
  generate: (e) => ae(`/api/sessions/${e}/generate`, { method: "POST" }),
  updateEditedResume: (e, t) => ae(`/api/sessions/${e}/edited-resume`, {
    method: "PUT",
    body: JSON.stringify({ edited_resume: t })
  }),
  resetEdits: (e) => ae(`/api/sessions/${e}/reset-edits`, { method: "POST" }),
  regenerate: (e, t) => ae(`/api/sessions/${e}/regenerate`, { method: "POST", body: JSON.stringify(t) }),
  getDiff: (e) => ae(`/api/sessions/${e}/diff`),
  getAts: (e) => ae(`/api/sessions/${e}/ats`),
  /** Downloads an export. Plain links cannot carry the Authorization header, so fetch it and save the blob. */
  downloadExport: async (e, t) => {
    const n = await fetch(`${za}/api/sessions/${e}/export/${t}`, { headers: Wd() });
    if (!n.ok) {
      let o = n.statusText;
      try {
        o = (await n.json()).detail || o;
      } catch {
      }
      throw new Hd(n.status, o);
    }
    const r = /filename="?([^";]+)"?/.exec(n.headers.get("Content-Disposition") || ""), l = URL.createObjectURL(await n.blob()), i = document.createElement("a");
    i.href = l, i.download = (r == null ? void 0 : r[1]) || `resume.${t}`, document.body.appendChild(i), i.click(), i.remove(), setTimeout(() => URL.revokeObjectURL(l), 1e3);
  }
};
let Qd = null;
function t0(e) {
  Qd = e.onHome ?? null;
}
function n0() {
  return Qd;
}
const r0 = {
  draft: "Draft",
  analyzed: "Analyzed",
  generated: "Generated",
  edited: "Edited"
}, l0 = {
  draft: "bg-slate-100 text-slate-500",
  analyzed: "bg-amber-50 text-amber-700",
  generated: "bg-emerald-50 text-emerald-700",
  edited: "bg-brand-50 text-brand-700"
}, i0 = [
  {
    icon: Od,
    tone: "bg-brand-50 text-brand-600",
    title: "Upload & paste",
    body: "Drop in your resume and the job description you're targeting."
  },
  {
    icon: Dd,
    tone: "bg-teal-50 text-teal-600",
    title: "We analyze the fit",
    body: "Matched, partially matched, missing, and unsupported requirements — clearly labeled."
  },
  {
    icon: Ad,
    tone: "bg-accent-50 text-accent-600",
    title: "Tailored, not invented",
    body: "A rewrite grounded entirely in what's already in your resume — nothing fabricated."
  }
];
function o0() {
  const [e, t] = k.useState([]), [n, r] = k.useState(!0), [l, i] = k.useState(!1), o = Nr(), u = n0(), s = async () => {
    r(!0);
    try {
      t(await K.listSessions());
    } finally {
      r(!1);
    }
  };
  k.useEffect(() => {
    s();
  }, []);
  const c = k.useMemo(() => {
    const h = e.filter((x) => x.status === "generated" || x.status === "edited").length, y = e.length - h;
    return { total: e.length, generated: h, inProgress: y };
  }, [e]), p = async () => {
    i(!0);
    try {
      const h = await K.createSession();
      o(`/session/${h.id}/job`);
    } finally {
      i(!1);
    }
  }, d = async () => {
    i(!0);
    try {
      const h = await K.createDemoSession();
      o(`/session/${h.id}/job`);
    } finally {
      i(!1);
    }
  }, m = async (h, y) => {
    y.stopPropagation(), await K.deleteSession(h), t((x) => x.filter((N) => N.id !== h));
  };
  return /* @__PURE__ */ a.jsxs("div", { className: "relative min-h-screen bg-slate-50", children: [
    /* @__PURE__ */ a.jsx("div", { className: "page-backdrop" }),
    /* @__PURE__ */ a.jsx("header", { className: "relative z-10 flex items-center px-6 py-6", children: /* @__PURE__ */ a.jsxs("div", { className: "mx-auto flex w-full max-w-[1800px] items-center gap-2 text-sm font-semibold text-slate-700", children: [
      /* @__PURE__ */ a.jsx("span", { className: "icon-badge bg-brand-600 text-white shadow-sm shadow-brand-200", children: /* @__PURE__ */ a.jsx(er, { size: 16 }) }),
      "ATS Resume Tailor",
      u && /* @__PURE__ */ a.jsxs("button", { type: "button", onClick: u, className: "btn-secondary ml-auto", children: [
        /* @__PURE__ */ a.jsx(Na, { size: 14 }),
        "Home"
      ] })
    ] }) }),
    /* @__PURE__ */ a.jsxs("main", { className: "relative z-10 mx-auto w-full max-w-[1800px] px-6 pb-20", children: [
      /* @__PURE__ */ a.jsxs("div", { className: "grid gap-8 lg:grid-cols-[1.4fr_1fr] lg:items-start", children: [
        /* @__PURE__ */ a.jsxs("div", { children: [
          /* @__PURE__ */ a.jsxs("span", { className: "badge mb-3 border border-brand-100 bg-white text-brand-600 shadow-sm", children: [
            /* @__PURE__ */ a.jsx(we, { size: 12 }),
            " Factually grounded, AI-tailored"
          ] }),
          /* @__PURE__ */ a.jsx("h1", { className: "text-3xl font-bold leading-tight text-slate-900 sm:text-4xl", children: "Let's get you your next resume." }),
          /* @__PURE__ */ a.jsx("p", { className: "mt-2 max-w-xl text-slate-500", children: "Upload your resume and a target job description. We'll analyze the fit, generate an ATS-optimized rewrite grounded entirely in your real experience, and show you exactly what changed and why." }),
          /* @__PURE__ */ a.jsxs("div", { className: "mt-5 flex flex-wrap gap-3", children: [
            /* @__PURE__ */ a.jsxs("button", { onClick: p, disabled: l, className: "btn-primary shadow-sm shadow-brand-200", children: [
              /* @__PURE__ */ a.jsx(Fd, { size: 16 }),
              " New tailoring session"
            ] }),
            /* @__PURE__ */ a.jsxs("button", { onClick: d, disabled: l, className: "btn-secondary", children: [
              /* @__PURE__ */ a.jsx(we, { size: 16 }),
              " Try with sample data"
            ] })
          ] })
        ] }),
        /* @__PURE__ */ a.jsxs("div", { className: "grid grid-cols-3 gap-2 lg:gap-3", children: [
          /* @__PURE__ */ a.jsx(ji, { icon: Xh, value: c.total, label: "Sessions", tone: "text-brand-600 bg-brand-50" }),
          /* @__PURE__ */ a.jsx(ji, { icon: qh, value: c.inProgress, label: "In progress", tone: "text-amber-600 bg-amber-50" }),
          /* @__PURE__ */ a.jsx(ji, { icon: we, value: c.generated, label: "Tailored", tone: "text-emerald-600 bg-emerald-50" })
        ] })
      ] }),
      /* @__PURE__ */ a.jsx("div", { className: "my-10 grid gap-3 sm:grid-cols-3", children: i0.map((h, y) => /* @__PURE__ */ a.jsxs("div", { className: "card relative overflow-hidden p-4", children: [
        /* @__PURE__ */ a.jsx("span", { className: "absolute right-3 top-3 text-3xl font-bold text-slate-50", children: `0${y + 1}` }),
        /* @__PURE__ */ a.jsx("span", { className: `icon-badge ${h.tone}`, children: /* @__PURE__ */ a.jsx(h.icon, { size: 16 }) }),
        /* @__PURE__ */ a.jsx("p", { className: "relative mt-3 text-sm font-semibold text-slate-800", children: h.title }),
        /* @__PURE__ */ a.jsx("p", { className: "relative mt-1 text-xs leading-relaxed text-slate-500", children: h.body })
      ] }, h.title)) }),
      /* @__PURE__ */ a.jsx("div", { className: "mb-4 flex items-center justify-between", children: /* @__PURE__ */ a.jsxs("h2", { className: "section-eyebrow", children: [
        /* @__PURE__ */ a.jsx(Kh, { size: 14 }),
        " Previous sessions"
      ] }) }),
      n ? /* @__PURE__ */ a.jsx("p", { className: "text-sm text-slate-400", children: "Loading sessions..." }) : e.length === 0 ? /* @__PURE__ */ a.jsxs("div", { className: "card flex flex-col items-center gap-3 p-10 text-center", children: [
        /* @__PURE__ */ a.jsx("span", { className: "icon-badge h-14 w-14 bg-brand-50 text-brand-400", children: /* @__PURE__ */ a.jsx(er, { size: 24 }) }),
        /* @__PURE__ */ a.jsx("p", { className: "text-sm text-slate-500", children: "No sessions yet. Start a new one above, or try the sample data." })
      ] }) : /* @__PURE__ */ a.jsx("div", { className: "grid gap-3 sm:grid-cols-2", children: e.map((h) => /* @__PURE__ */ a.jsxs(
        "button",
        {
          onClick: () => o(`/session/${h.id}/job`),
          className: "card group relative flex items-start gap-3 p-4 text-left transition-shadow hover:border-brand-200 hover:shadow-md",
          children: [
            /* @__PURE__ */ a.jsx("span", { className: "icon-badge shrink-0 bg-slate-50 text-slate-400 group-hover:bg-brand-50 group-hover:text-brand-500", children: /* @__PURE__ */ a.jsx(er, { size: 16 }) }),
            /* @__PURE__ */ a.jsxs("div", { className: "min-w-0 flex-1", children: [
              /* @__PURE__ */ a.jsx("p", { className: "pr-6 font-medium text-slate-800 line-clamp-2", children: h.title }),
              /* @__PURE__ */ a.jsxs("p", { className: "mt-1 truncate text-xs text-slate-400", children: [
                h.resume_filename || "No resume yet",
                " ",
                h.jd_job_title ? `· ${h.jd_job_title}` : ""
              ] }),
              /* @__PURE__ */ a.jsxs("div", { className: "mt-3 flex items-center justify-between", children: [
                /* @__PURE__ */ a.jsx("span", { className: `badge ${l0[h.status] ?? "bg-slate-100 text-slate-500"}`, children: r0[h.status] ?? h.status }),
                /* @__PURE__ */ a.jsxs("span", { className: "flex items-center gap-1 text-xs text-slate-400", children: [
                  new Date(h.updated_at).toLocaleDateString(),
                  /* @__PURE__ */ a.jsx(Ea, { size: 11, className: "opacity-0 transition-opacity group-hover:opacity-100" })
                ] })
              ] })
            ] }),
            /* @__PURE__ */ a.jsx(
              "span",
              {
                onClick: (y) => m(h.id, y),
                className: "absolute right-3 top-3 hidden rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-500 group-hover:block",
                children: /* @__PURE__ */ a.jsx($d, { size: 14 })
              }
            )
          ]
        },
        h.id
      )) })
    ] })
  ] });
}
function ji({
  icon: e,
  value: t,
  label: n,
  tone: r
}) {
  return /* @__PURE__ */ a.jsxs("div", { className: "card flex flex-col items-center gap-1 px-2 py-4 text-center", children: [
    /* @__PURE__ */ a.jsx("span", { className: `icon-badge ${r}`, children: /* @__PURE__ */ a.jsx(e, { size: 15 }) }),
    /* @__PURE__ */ a.jsx("p", { className: "text-xl font-bold text-slate-800", children: t }),
    /* @__PURE__ */ a.jsx("p", { className: "text-[11px] leading-tight text-slate-400", children: n })
  ] });
}
function Kd(e) {
  var t, n, r = "";
  if (typeof e == "string" || typeof e == "number") r += e;
  else if (typeof e == "object") if (Array.isArray(e)) {
    var l = e.length;
    for (t = 0; t < l; t++) e[t] && (n = Kd(e[t])) && (r && (r += " "), r += n);
  } else for (n in e) e[n] && (r && (r += " "), r += n);
  return r;
}
function me() {
  for (var e, t, n = 0, r = "", l = arguments.length; n < l; n++) (e = arguments[n]) && (t = Kd(e)) && (r && (r += " "), r += t);
  return r;
}
const a0 = {
  job: "Job",
  processing: "Resume",
  review: "Review"
}, Gs = ["job", "processing", "review"];
function s0({ currentStep: e }) {
  const t = e === "review" ? 2 : 0;
  return /* @__PURE__ */ a.jsx("ol", { className: "flex items-center gap-2 text-xs", children: Gs.map((n, r) => /* @__PURE__ */ a.jsxs("li", { className: "flex items-center gap-2", children: [
    /* @__PURE__ */ a.jsxs(
      "span",
      {
        className: me(
          "flex items-center gap-1 rounded-full px-2.5 py-1 font-medium",
          r === t ? "bg-brand-50 text-brand-700" : "text-slate-400"
        ),
        children: [
          /* @__PURE__ */ a.jsx(
            "span",
            {
              className: me("h-1.5 w-1.5 rounded-full", r === t ? "bg-brand-600" : "bg-slate-300")
            }
          ),
          a0[n]
        ]
      }
    ),
    r < Gs.length - 1 && /* @__PURE__ */ a.jsx(Ea, { size: 12, className: "text-slate-300" })
  ] }, n)) });
}
const u0 = {}, qs = (e) => {
  let t;
  const n = /* @__PURE__ */ new Set(), r = (p, d) => {
    const m = typeof p == "function" ? p(t) : p;
    if (!Object.is(m, t)) {
      const h = t;
      t = d ?? (typeof m != "object" || m === null) ? m : Object.assign({}, t, m), n.forEach((y) => y(t, h));
    }
  }, l = () => t, s = { setState: r, getState: l, getInitialState: () => c, subscribe: (p) => (n.add(p), () => n.delete(p)), destroy: () => {
    (u0 ? "production" : void 0) !== "production" && console.warn(
      "[DEPRECATED] The `destroy` method will be unsupported in a future version. Instead use unsubscribe function returned by subscribe. Everything will be garbage-collected if store is garbage-collected."
    ), n.clear();
  } }, c = t = e(r, l, s);
  return s;
}, c0 = (e) => e ? qs(e) : qs;
var Yd = { exports: {} }, Xd = {}, Jd = { exports: {} }, Gd = {};
/**
 * @license React
 * use-sync-external-store-shim.production.js
 *
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */
var Sn = k;
function d0(e, t) {
  return e === t && (e !== 0 || 1 / e === 1 / t) || e !== e && t !== t;
}
var f0 = typeof Object.is == "function" ? Object.is : d0, p0 = Sn.useState, m0 = Sn.useEffect, h0 = Sn.useLayoutEffect, g0 = Sn.useDebugValue;
function v0(e, t) {
  var n = t(), r = p0({ inst: { value: n, getSnapshot: t } }), l = r[0].inst, i = r[1];
  return h0(
    function() {
      l.value = n, l.getSnapshot = t, Si(l) && i({ inst: l });
    },
    [e, n, t]
  ), m0(
    function() {
      return Si(l) && i({ inst: l }), e(function() {
        Si(l) && i({ inst: l });
      });
    },
    [e]
  ), g0(n), n;
}
function Si(e) {
  var t = e.getSnapshot;
  e = e.value;
  try {
    var n = t();
    return !f0(e, n);
  } catch {
    return !0;
  }
}
function y0(e, t) {
  return t();
}
var x0 = typeof window > "u" || typeof window.document > "u" || typeof window.document.createElement > "u" ? y0 : v0;
Gd.useSyncExternalStore = Sn.useSyncExternalStore !== void 0 ? Sn.useSyncExternalStore : x0;
Jd.exports = Gd;
var w0 = Jd.exports;
/**
 * @license React
 * use-sync-external-store-shim/with-selector.production.js
 *
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */
var Hl = k, k0 = w0;
function b0(e, t) {
  return e === t && (e !== 0 || 1 / e === 1 / t) || e !== e && t !== t;
}
var j0 = typeof Object.is == "function" ? Object.is : b0, S0 = k0.useSyncExternalStore, N0 = Hl.useRef, E0 = Hl.useEffect, C0 = Hl.useMemo, _0 = Hl.useDebugValue;
Xd.useSyncExternalStoreWithSelector = function(e, t, n, r, l) {
  var i = N0(null);
  if (i.current === null) {
    var o = { hasValue: !1, value: null };
    i.current = o;
  } else o = i.current;
  i = C0(
    function() {
      function s(h) {
        if (!c) {
          if (c = !0, p = h, h = r(h), l !== void 0 && o.hasValue) {
            var y = o.value;
            if (l(y, h))
              return d = y;
          }
          return d = h;
        }
        if (y = d, j0(p, h)) return y;
        var x = r(h);
        return l !== void 0 && l(y, x) ? (p = h, y) : (p = h, d = x);
      }
      var c = !1, p, d, m = n === void 0 ? null : n;
      return [
        function() {
          return s(t());
        },
        m === null ? void 0 : function() {
          return s(m());
        }
      ];
    },
    [t, n, r, l]
  );
  var u = S0(e, i[0], i[1]);
  return E0(
    function() {
      o.hasValue = !0, o.value = u;
    },
    [u]
  ), _0(u), u;
};
Yd.exports = Xd;
var z0 = Yd.exports;
const P0 = /* @__PURE__ */ su(z0), qd = {}, { useDebugValue: L0 } = xu, { useSyncExternalStoreWithSelector: T0 } = P0;
let Zs = !1;
const R0 = (e) => e;
function M0(e, t = R0, n) {
  (qd ? "production" : void 0) !== "production" && n && !Zs && (console.warn(
    "[DEPRECATED] Use `createWithEqualityFn` instead of `create` or use `useStoreWithEqualityFn` instead of `useStore`. They can be imported from 'zustand/traditional'. https://github.com/pmndrs/zustand/discussions/1937"
  ), Zs = !0);
  const r = T0(
    e.subscribe,
    e.getState,
    e.getServerState || e.getInitialState,
    t,
    n
  );
  return L0(r), r;
}
const eu = (e) => {
  (qd ? "production" : void 0) !== "production" && typeof e != "function" && console.warn(
    "[DEPRECATED] Passing a vanilla store will be unsupported in a future version. Instead use `import { useStore } from 'zustand'`."
  );
  const t = typeof e == "function" ? c0(e) : e, n = (r, l) => M0(t, r, l);
  return Object.assign(n, t), n;
}, O0 = (e) => e ? eu(e) : eu, No = ["job", "processing", "review"];
async function Oe(e, t) {
  e({ loading: !0, error: null });
  try {
    const n = await t();
    return e({ loading: !1 }), n;
  } catch (n) {
    e({ loading: !1, error: n instanceof Error ? n.message : "Something went wrong" });
    return;
  }
}
const Ue = O0((e, t) => ({
  session: null,
  loading: !1,
  error: null,
  clearError: () => e({ error: null }),
  loadSession: async (n) => {
    await Oe(e, async () => {
      const r = await K.getSession(n);
      e({ session: r });
    });
  },
  createSession: async () => {
    const n = await Oe(e, async () => {
      const r = await K.createSession(), l = await K.getSession(r.id);
      return e({ session: l }), r.id;
    });
    if (!n) throw new Error("Failed to create session");
    return n;
  },
  createDemoSession: async () => {
    const n = await Oe(e, async () => {
      const r = await K.createDemoSession(), l = await K.getSession(r.id);
      return e({ session: l }), r.id;
    });
    if (!n) throw new Error("Failed to create demo session");
    return n;
  },
  uploadResume: async (n) => {
    const r = t().session;
    r && await Oe(e, async () => {
      const l = await K.uploadResume(r.id, n);
      e({ session: l });
    });
  },
  setJdText: async (n) => {
    const r = t().session;
    r && await Oe(e, async () => {
      const l = await K.setJdText(r.id, n);
      e({ session: l });
    });
  },
  uploadJd: async (n) => {
    const r = t().session;
    r && await Oe(e, async () => {
      const l = await K.uploadJd(r.id, n);
      e({ session: l });
    });
  },
  runAnalysis: async () => {
    const n = t().session;
    n && await Oe(e, async () => {
      const r = await K.runAnalysis(n.id);
      e({ session: r });
    });
  },
  generate: async () => {
    const n = t().session;
    n && await Oe(e, async () => {
      const r = await K.generate(n.id);
      e({ session: r });
    });
  },
  updateEditedResume: async (n) => {
    const r = t().session;
    r && await Oe(e, async () => {
      const l = await K.updateEditedResume(r.id, n);
      e({ session: l });
    });
  },
  resetEdits: async () => {
    const n = t().session;
    n && await Oe(e, async () => {
      const r = await K.resetEdits(n.id);
      e({ session: r });
    });
  },
  regenerate: async (n) => {
    const r = t().session;
    r && await Oe(e, async () => {
      const l = await K.regenerate(r.id, n);
      e({ session: l });
    });
  },
  reset: () => e({ session: null, error: null, loading: !1 })
}));
function tu({ children: e }) {
  const { step: t } = zd(), { loading: n, error: r, clearError: l } = Ue();
  return /* @__PURE__ */ a.jsxs("div", { className: "relative min-h-[70vh] overflow-hidden rounded-2xl bg-slate-50", children: [
    /* @__PURE__ */ a.jsx("div", { className: "page-backdrop" }),
    /* @__PURE__ */ a.jsxs("header", { className: "relative z-10 flex flex-col-reverse items-center gap-3 px-4 py-6 sm:flex-row sm:justify-center", children: [
      /* @__PURE__ */ a.jsx(s0, { currentStep: t || "job" }),
      /* @__PURE__ */ a.jsxs(Oh, { to: "/", className: "btn-secondary self-end sm:absolute sm:right-4 sm:top-5", children: [
        /* @__PURE__ */ a.jsx(Na, { size: 14 }),
        "Dashboard"
      ] })
    ] }),
    n && /* @__PURE__ */ a.jsx("div", { className: "relative z-10 mx-auto h-0.5 max-w-[1800px] overflow-hidden rounded-full bg-brand-100", children: /* @__PURE__ */ a.jsx("div", { className: "h-full w-1/3 animate-[loading_1.2s_ease-in-out_infinite] rounded-full bg-brand-600" }) }),
    r && /* @__PURE__ */ a.jsxs("div", { className: "relative z-10 mx-auto mt-4 flex max-w-[1800px] items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800", children: [
      /* @__PURE__ */ a.jsx(Ud, { size: 16, className: "mt-0.5 shrink-0" }),
      /* @__PURE__ */ a.jsx("p", { className: "flex-1", children: r }),
      /* @__PURE__ */ a.jsx("button", { onClick: l, className: "text-red-500 hover:text-red-700", children: /* @__PURE__ */ a.jsx(Bd, { size: 16 }) })
    ] }),
    /* @__PURE__ */ a.jsx("main", { className: "relative z-10 mx-auto w-full max-w-[1800px] px-4 pb-16 pt-2", children: e }),
    /* @__PURE__ */ a.jsx("style", { children: `
        @keyframes loading {
          0% { transform: translateX(-100%); }
          100% { transform: translateX(300%); }
        }
      ` })
  ] });
}
function Zd({ label: e }) {
  return /* @__PURE__ */ a.jsxs("div", { className: "flex flex-col items-center justify-center gap-3 py-24 text-slate-500", children: [
    /* @__PURE__ */ a.jsx(Id, { className: "animate-spin text-brand-600", size: 32 }),
    /* @__PURE__ */ a.jsx("p", { className: "text-sm", children: e })
  ] });
}
const D0 = `AI Developer — Fictional Company: Northstar Analytics Inc.

About the role
Northstar Analytics is hiring an AI Developer to build and ship LLM-powered features across our product suite, from prototyping to production.

Required Qualifications
- 3+ years of professional software engineering experience, with at least 1+ year working directly with LLMs or applied ML.
- Strong Python skills; experience building and consuming REST APIs.
- Hands-on experience with at least one major LLM provider API (OpenAI, Anthropic, or similar).
- Experience with prompt engineering and structured output validation (e.g. JSON schema, Pydantic).
- Familiarity with vector databases or retrieval-augmented generation (RAG) patterns.

Preferred Qualifications
- Experience fine-tuning or evaluating LLMs.
- Familiarity with LangChain, LlamaIndex, or similar orchestration frameworks.
- Experience with Docker and cloud deployment (AWS, GCP, or Azure).
- Exposure to MLOps practices (model versioning, monitoring, evaluation pipelines).

Responsibilities
- Design and implement AI-powered features end-to-end, from prompt design to production API.
- Build evaluation harnesses to catch regressions in model output quality.
- Collaborate with product and design to scope what is feasible with current LLM capabilities.
- Own reliability and cost/latency tradeoffs for AI-powered endpoints.
- Stay current with the LLM tooling landscape and bring in new techniques as they mature.

This is a mid-level individual contributor role reporting to the Head of Engineering.`, I0 = {
  good: { label: "Extracted cleanly.", tone: "text-emerald-700 bg-emerald-50 border-emerald-200" },
  fair: { label: "Extraction is a little thin — double-check below.", tone: "text-amber-700 bg-amber-50 border-amber-200" },
  poor: { label: "Extraction quality looks poor — review carefully.", tone: "text-red-700 bg-red-50 border-red-200" },
  empty: { label: "No text could be extracted from this file.", tone: "text-red-700 bg-red-50 border-red-200" }
};
function F0({ onNext: e }) {
  const { session: t, uploadResume: n, uploadJd: r, setJdText: l, loading: i } = Ue(), o = k.useRef(null), u = k.useRef(null), [s, c] = k.useState((t == null ? void 0 : t.jd_raw_text) || ""), [p, d] = k.useState(!1), [m, h] = k.useState(!1), y = t == null ? void 0 : t.resume_extraction_meta, x = y != null && y.quality ? I0[y.quality] : null, N = async (w) => {
    await n(w);
  }, g = () => {
    c(D0);
  }, f = !!(t != null && t.resume_raw_text) && s.trim().length > 0 && !m && !i, v = async () => {
    if (f) {
      h(!0);
      try {
        s.trim() !== ((t == null ? void 0 : t.jd_raw_text) || "").trim() && await l(s), e();
      } finally {
        h(!1);
      }
    }
  };
  return /* @__PURE__ */ a.jsxs("div", { className: "mx-auto w-full max-w-[1800px] space-y-6 pt-8", children: [
    /* @__PURE__ */ a.jsxs("div", { children: [
      /* @__PURE__ */ a.jsxs("span", { className: "badge mb-3 border border-brand-100 bg-white text-brand-600 shadow-sm", children: [
        /* @__PURE__ */ a.jsx(we, { size: 12 }),
        " Step 1 of 3"
      ] }),
      /* @__PURE__ */ a.jsx("h1", { className: "text-3xl font-bold text-slate-900", children: "Let's build your next resume." }),
      /* @__PURE__ */ a.jsx("p", { className: "mt-1 text-slate-500", children: "Start with the job description and the resume you already have." })
    ] }),
    /* @__PURE__ */ a.jsxs("div", { className: "grid gap-3 sm:grid-cols-3", children: [
      /* @__PURE__ */ a.jsx(Ni, { icon: Xs, tone: "bg-brand-50 text-brand-600", text: "Paste the full JD — more context means better matching." }),
      /* @__PURE__ */ a.jsx(Ni, { icon: _a, tone: "bg-teal-50 text-teal-600", text: "Nothing is fabricated — every rewrite traces back to your resume." }),
      /* @__PURE__ */ a.jsx(Ni, { icon: bi, tone: "bg-accent-50 text-accent-600", text: "PDF or DOCX, up to 10MB — we'll show you exactly what we read." })
    ] }),
    /* @__PURE__ */ a.jsxs("div", { className: "grid gap-4 sm:grid-cols-2", children: [
      /* @__PURE__ */ a.jsxs("div", { className: "card p-5", children: [
        /* @__PURE__ */ a.jsxs("p", { className: "section-eyebrow", children: [
          /* @__PURE__ */ a.jsx(Xs, { size: 12 }),
          " Job description"
        ] }),
        /* @__PURE__ */ a.jsx("p", { className: "mb-3 mt-1 text-sm text-slate-500", children: "What are they looking for?" }),
        /* @__PURE__ */ a.jsx(
          "textarea",
          {
            className: "input min-h-[260px] resize-none text-sm",
            placeholder: "Paste the job description here...",
            value: s,
            onChange: (w) => c(w.target.value)
          }
        ),
        /* @__PURE__ */ a.jsxs("div", { className: "mt-2 flex items-center justify-between text-xs text-slate-400", children: [
          /* @__PURE__ */ a.jsxs("span", { children: [
            s.length,
            " characters"
          ] }),
          /* @__PURE__ */ a.jsxs("div", { className: "flex gap-3", children: [
            /* @__PURE__ */ a.jsx("button", { className: "text-brand-600 hover:underline", onClick: () => {
              var w;
              return (w = u.current) == null ? void 0 : w.click();
            }, children: "Upload a document instead" }),
            /* @__PURE__ */ a.jsx("button", { className: "text-brand-600 hover:underline", onClick: g, children: "Use sample role" })
          ] })
        ] }),
        /* @__PURE__ */ a.jsx(
          "input",
          {
            ref: u,
            type: "file",
            accept: ".pdf,.docx",
            className: "hidden",
            onChange: (w) => {
              var S;
              const j = (S = w.target.files) == null ? void 0 : S[0];
              j && r(j).then(() => {
                var C;
                return c(((C = Ue.getState().session) == null ? void 0 : C.jd_raw_text) || "");
              });
            }
          }
        )
      ] }),
      /* @__PURE__ */ a.jsxs("div", { className: "card p-5", children: [
        /* @__PURE__ */ a.jsxs("p", { className: "section-eyebrow", children: [
          /* @__PURE__ */ a.jsx(bi, { size: 12 }),
          " Current resume"
        ] }),
        /* @__PURE__ */ a.jsx("p", { className: "mb-3 mt-1 text-sm text-slate-500", children: "Start with the resume you already have." }),
        /* @__PURE__ */ a.jsxs(
          "div",
          {
            onDragOver: (w) => {
              w.preventDefault(), d(!0);
            },
            onDragLeave: () => d(!1),
            onDrop: (w) => {
              var S;
              w.preventDefault(), d(!1);
              const j = (S = w.dataTransfer.files) == null ? void 0 : S[0];
              j && N(j);
            },
            onClick: () => {
              var w;
              return (w = o.current) == null ? void 0 : w.click();
            },
            className: `flex min-h-[260px] cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed text-center transition-colors ${p ? "border-brand-500 bg-brand-50" : "border-slate-200"}`,
            children: [
              t != null && t.resume_filename ? /* @__PURE__ */ a.jsxs("div", { className: "flex flex-col items-center gap-2 px-4", children: [
                /* @__PURE__ */ a.jsx(bi, { size: 28, className: "text-brand-500" }),
                /* @__PURE__ */ a.jsx("p", { className: "text-sm font-medium text-slate-700", children: t.resume_filename }),
                /* @__PURE__ */ a.jsx("p", { className: "text-xs text-slate-400", children: "Click to replace" })
              ] }) : /* @__PURE__ */ a.jsxs(a.Fragment, { children: [
                /* @__PURE__ */ a.jsx("div", { className: "flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50", children: /* @__PURE__ */ a.jsx(Od, { size: 20, className: "text-brand-500" }) }),
                /* @__PURE__ */ a.jsx("p", { className: "font-medium text-slate-700", children: "Drop your resume here" }),
                /* @__PURE__ */ a.jsx("p", { className: "text-xs text-slate-400", children: "PDF or DOCX · up to 10MB" }),
                /* @__PURE__ */ a.jsx("span", { className: "btn-secondary btn-sm mt-1 pointer-events-none", children: "Browse files" })
              ] }),
              /* @__PURE__ */ a.jsx(
                "input",
                {
                  ref: o,
                  type: "file",
                  accept: ".pdf,.docx",
                  className: "hidden",
                  onChange: (w) => {
                    var S;
                    const j = (S = w.target.files) == null ? void 0 : S[0];
                    j && N(j);
                  }
                }
              )
            ]
          }
        ),
        x && /* @__PURE__ */ a.jsxs("div", { className: `mt-3 flex items-start gap-2 rounded-lg border px-3 py-2 text-xs ${x.tone}`, children: [
          (y == null ? void 0 : y.quality) === "good" ? /* @__PURE__ */ a.jsx(Ca, { size: 14, className: "mt-0.5 shrink-0" }) : /* @__PURE__ */ a.jsx(Ud, { size: 14, className: "mt-0.5 shrink-0" }),
          /* @__PURE__ */ a.jsx("span", { children: x.label })
        ] })
      ] })
    ] }),
    (t == null ? void 0 : t.resume_raw_text) && /* @__PURE__ */ a.jsxs("details", { className: "card p-5 text-sm text-slate-500", children: [
      /* @__PURE__ */ a.jsx("summary", { className: "cursor-pointer text-xs font-semibold uppercase tracking-wide text-slate-400", children: "Extracted resume text — verify this looks right" }),
      /* @__PURE__ */ a.jsx("pre", { className: "mt-3 max-h-56 overflow-y-auto whitespace-pre-wrap text-xs text-slate-600", children: t.resume_raw_text })
    ] }),
    /* @__PURE__ */ a.jsxs("div", { className: "card flex items-center justify-between p-5", children: [
      /* @__PURE__ */ a.jsx("p", { className: "text-sm text-slate-500", children: "Your resume will be tailored to this specific role." }),
      /* @__PURE__ */ a.jsxs("button", { className: "btn-primary", disabled: !f, onClick: v, children: [
        m ? "Starting..." : "Generate tailored resume",
        !m && /* @__PURE__ */ a.jsx("span", { "aria-hidden": !0, children: "→" })
      ] })
    ] })
  ] });
}
function Ni({ icon: e, tone: t, text: n }) {
  return /* @__PURE__ */ a.jsxs("div", { className: "flex items-start gap-2.5 rounded-xl border border-slate-200 bg-white/70 p-3", children: [
    /* @__PURE__ */ a.jsx("span", { className: `icon-badge h-7 w-7 shrink-0 ${t}`, children: /* @__PURE__ */ a.jsx(e, { size: 13 }) }),
    /* @__PURE__ */ a.jsx("p", { className: "text-xs leading-snug text-slate-500", children: n })
  ] });
}
const Ei = [
  {
    key: "analyze",
    label: "Reading the role",
    detail: "Extracting requirements from the JD and matching them against your resume.",
    icon: Dd
  },
  {
    key: "generate",
    label: "Reworking relevant experience",
    detail: "Rewriting bullets and your summary using only what's already in your resume.",
    icon: Ad
  },
  {
    key: "finalize",
    label: "Formatting your resume",
    detail: "Running a factuality check and scoring ATS compatibility.",
    icon: _a
  }
], nu = [
  "Tailoring reorders and rephrases — it never invents an employer, title, or skill.",
  "Every claim in the rewrite is cross-checked against your original resume afterward.",
  "You'll be able to accept or reject each individual change before exporting.",
  "The ATS score is a heuristic, not a guarantee of how any one vendor's system will parse it."
];
function ru(e) {
  return !e || !e.resume_analysis || !e.jd_analysis || !e.match_analysis ? "analyze" : e.generated_resume ? "finalize" : "generate";
}
function $0({ onDone: e, onBack: t }) {
  const { session: n, error: r, runAnalysis: l, generate: i } = Ue(), [o, u] = k.useState(ru(n)), [s, c] = k.useState(0);
  k.useEffect(() => {
    const y = ru(n);
    if (u(y), y === "finalize") {
      const x = setTimeout(() => {
        u("done"), e();
      }, 700);
      return () => clearTimeout(x);
    }
  }, [n == null ? void 0 : n.resume_analysis, n == null ? void 0 : n.generated_resume]);
  const p = k.useRef(!1);
  k.useEffect(() => {
    if (p.current) return;
    p.current = !0;
    const y = Ue.getState().session;
    !y || y.generated_resume || (async () => ((!y.resume_analysis || !y.jd_analysis || !y.match_analysis) && await l(), Ue.getState().error || await i()))();
  }, []), k.useEffect(() => {
    const y = setInterval(() => c((x) => (x + 1) % nu.length), 4e3);
    return () => clearInterval(y);
  }, []);
  const d = Ei.findIndex((y) => y.key === o), m = o === "done" ? 100 : Math.round((d + 0.5) / Ei.length * 100), h = async () => {
    !(n != null && n.resume_analysis) && (await l(), Ue.getState().error) || await i();
  };
  return /* @__PURE__ */ a.jsxs("div", { className: "mx-auto max-w-2xl space-y-6 pt-8", children: [
    /* @__PURE__ */ a.jsxs("div", { children: [
      /* @__PURE__ */ a.jsxs("span", { className: "badge mb-3 border border-brand-100 bg-white text-brand-600 shadow-sm", children: [
        /* @__PURE__ */ a.jsx(we, { size: 12 }),
        " Step 2 of 3"
      ] }),
      /* @__PURE__ */ a.jsx("h1", { className: "text-2xl font-bold text-slate-900", children: "Tailor your resume for your next application" }),
      /* @__PURE__ */ a.jsx("p", { className: "mt-1 text-slate-500", children: "We'll reshape the content around what the employer is actually looking for — without inventing experience." })
    ] }),
    /* @__PURE__ */ a.jsxs("div", { className: "card p-6", children: [
      /* @__PURE__ */ a.jsxs("div", { className: "mb-1 flex items-center justify-between", children: [
        /* @__PURE__ */ a.jsx("p", { className: "font-semibold text-slate-800", children: "Building your tailored resume" }),
        /* @__PURE__ */ a.jsxs("span", { className: "text-xs font-medium text-brand-600", children: [
          m,
          "%"
        ] })
      ] }),
      /* @__PURE__ */ a.jsx("div", { className: "mb-5 h-1.5 overflow-hidden rounded-full bg-slate-100", children: /* @__PURE__ */ a.jsx(
        "div",
        {
          className: "h-full rounded-full bg-gradient-to-r from-brand-400 to-brand-600 transition-all duration-700",
          style: { width: `${m}%` }
        }
      ) }),
      /* @__PURE__ */ a.jsx("ul", { className: "space-y-3", children: Ei.map((y, x) => {
        const N = x < d || o === "done", g = x === d && o !== "done";
        return /* @__PURE__ */ a.jsxs(
          "li",
          {
            className: `flex items-start gap-3 rounded-xl border p-3 transition-colors ${g ? "border-brand-200 bg-brand-50/60" : "border-transparent"}`,
            children: [
              /* @__PURE__ */ a.jsx(
                "span",
                {
                  className: `icon-badge shrink-0 ${N ? "bg-emerald-50 text-emerald-600" : g ? "bg-brand-100 text-brand-600" : "bg-slate-100 text-slate-400"}`,
                  children: N ? /* @__PURE__ */ a.jsx(Vh, { size: 16 }) : g ? /* @__PURE__ */ a.jsx(Id, { size: 16, className: "animate-spin" }) : /* @__PURE__ */ a.jsx(y.icon, { size: 16 })
                }
              ),
              /* @__PURE__ */ a.jsxs("div", { children: [
                /* @__PURE__ */ a.jsx("p", { className: `text-sm font-medium ${N || g ? "text-slate-800" : "text-slate-400"}`, children: y.label }),
                /* @__PURE__ */ a.jsx("p", { className: "text-xs text-slate-400", children: y.detail })
              ] })
            ]
          },
          y.key
        );
      }) })
    ] }),
    /* @__PURE__ */ a.jsxs("div", { className: "flex items-center gap-2.5 rounded-xl border border-dashed border-slate-200 bg-white/60 px-4 py-3", children: [
      /* @__PURE__ */ a.jsx("span", { className: "icon-badge h-7 w-7 shrink-0 bg-accent-50 text-accent-600", children: /* @__PURE__ */ a.jsx(we, { size: 13 }) }),
      /* @__PURE__ */ a.jsx("p", { className: "text-xs text-slate-500", children: nu[s] })
    ] }),
    r && /* @__PURE__ */ a.jsxs("div", { className: "card space-y-3 p-6 text-center", children: [
      /* @__PURE__ */ a.jsx("p", { className: "text-sm text-red-600", children: r }),
      /* @__PURE__ */ a.jsxs("div", { className: "flex justify-center gap-3", children: [
        /* @__PURE__ */ a.jsx("button", { className: "btn-secondary", onClick: t, children: "Back" }),
        /* @__PURE__ */ a.jsx("button", { className: "btn-primary", onClick: h, children: "Retry" })
      ] })
    ] })
  ] });
}
const U0 = ["summary", "skills", "experience", "projects", "education", "certifications", "awards"];
function lu(e, t, n, r) {
  return !e || e.section !== t || !e.entryLabel ? !1 : new RegExp(`^${t}\\[${n}\\].*::bullet\\[${r}\\]$`).test(e.entryLabel);
}
function mt({
  resume: e,
  highlight: t,
  scale: n = "normal"
}) {
  const r = "section_order" in e ? e.section_order : U0, l = n === "large";
  return /* @__PURE__ */ a.jsxs(
    "div",
    {
      className: me(
        // A4 aspect ratio (210:297) so the page reads as an actual document rather than a
        // stretched box — width is capped and centered, height (and therefore any extra white
        // space) follows from that ratio instead of the parent's full width.
        "mx-auto aspect-[210/297] w-full overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-sm",
        l ? "max-w-[900px] p-10 text-base leading-relaxed" : "max-w-[650px] p-6 text-sm"
      ),
      children: [
        /* @__PURE__ */ a.jsx("h3", { className: me("font-bold text-slate-900", l ? "text-2xl" : "text-lg"), children: e.contact.name || "Untitled" }),
        /* @__PURE__ */ a.jsx("p", { className: me("mb-4 text-slate-500", l ? "text-sm" : "text-xs"), children: [e.contact.email, e.contact.phone, e.contact.location].filter(Boolean).join(" | ") }),
        r.map((i) => i === "summary" && e.summary ? /* @__PURE__ */ a.jsx(Tt, { title: "Profile", children: /* @__PURE__ */ a.jsx("p", { className: me("rounded-md", (t == null ? void 0 : t.section) === "summary" && "-m-1.5 bg-brand-50 p-1.5 ring-1 ring-brand-200"), children: e.summary }) }, i) : i === "skills" && (e.skills.length || e.technical_skills.length) ? /* @__PURE__ */ a.jsx(Tt, { title: "Skills", children: /* @__PURE__ */ a.jsx("p", { className: me("rounded-md", (t == null ? void 0 : t.section) === "skills" && "-m-1.5 bg-brand-50 p-1.5 ring-1 ring-brand-200"), children: [.../* @__PURE__ */ new Set([...e.technical_skills, ...e.skills])].join(", ") }) }, i) : i === "experience" && e.experience.length > 0 ? /* @__PURE__ */ a.jsx(Tt, { title: "Experience", children: e.experience.map((o, u) => /* @__PURE__ */ a.jsxs("div", { className: "mb-3", children: [
          /* @__PURE__ */ a.jsxs("p", { className: "font-semibold text-slate-800", children: [
            o.title,
            " ",
            o.company ? `— ${o.company}` : ""
          ] }),
          /* @__PURE__ */ a.jsx("ul", { className: "ml-4 list-disc text-slate-600", children: o.bullets.map((s, c) => /* @__PURE__ */ a.jsx(
            "li",
            {
              className: me(
                "rounded",
                lu(t, "experience", u, c) && "-ml-1 bg-brand-50 pl-1 ring-1 ring-brand-200"
              ),
              children: s
            },
            c
          )) })
        ] }, u)) }, i) : i === "projects" && e.projects.length > 0 ? /* @__PURE__ */ a.jsx(Tt, { title: "Selected Projects", children: e.projects.map((o, u) => /* @__PURE__ */ a.jsxs("div", { className: "mb-2", children: [
          /* @__PURE__ */ a.jsx("p", { className: "font-semibold text-slate-800", children: o.name }),
          /* @__PURE__ */ a.jsx("ul", { className: "ml-4 list-disc text-slate-600", children: o.bullets.map((s, c) => /* @__PURE__ */ a.jsx(
            "li",
            {
              className: me(
                "rounded",
                lu(t, "projects", u, c) && "-ml-1 bg-brand-50 pl-1 ring-1 ring-brand-200"
              ),
              children: s
            },
            c
          )) })
        ] }, u)) }, i) : i === "education" && e.education.length > 0 ? /* @__PURE__ */ a.jsx(Tt, { title: "Education", children: e.education.map((o, u) => /* @__PURE__ */ a.jsxs("p", { className: "text-slate-700", children: [
          o.degree,
          " — ",
          o.institution
        ] }, u)) }, i) : i === "certifications" && e.certifications.length > 0 ? /* @__PURE__ */ a.jsx(Tt, { title: "Certifications", children: /* @__PURE__ */ a.jsx("p", { children: e.certifications.join(", ") }) }, i) : i === "awards" && e.awards.length > 0 ? /* @__PURE__ */ a.jsx(Tt, { title: "Awards", children: /* @__PURE__ */ a.jsx("p", { children: e.awards.join(", ") }) }, i) : null)
      ]
    }
  );
}
function Tt({ title: e, children: t }) {
  return /* @__PURE__ */ a.jsxs("div", { className: "mb-4", children: [
    /* @__PURE__ */ a.jsx("h4", { className: "mb-1 text-xs font-semibold uppercase tracking-wide text-slate-400", children: e }),
    t
  ] });
}
function A0(e, t) {
  var n;
  if (e === "summary") return "Profile";
  if (e === "experience") return "Experience";
  if (e === "projects") {
    const r = t == null ? void 0 : t.match(/projects\[\d+\]\s*(.*?)(?:::bullet|$)/), l = (n = r == null ? void 0 : r[1]) == null ? void 0 : n.trim();
    return l ? `Project — ${l}` : "Project";
  }
  return e.charAt(0).toUpperCase() + e.slice(1);
}
function ef(e, t) {
  const n = [], r = e.resume_analysis, l = e.generated_resume;
  if (r && l) {
    const i = [...r.technical_skills, ...r.skills.filter((s) => !r.technical_skills.includes(s))], o = [...l.technical_skills, ...l.skills.filter((s) => !l.technical_skills.includes(s))];
    !(i.length === o.length && i.every((s) => o.includes(s))) && (i.length || o.length) && n.push({
      id: "skills",
      title: "Skills",
      badge: o.length > i.length ? "Added" : "Improved",
      original: i.join(", ") || "(none listed)",
      tailored: o.join(", ") || "(none listed)",
      why: "Reprioritized and filtered to the skills most relevant to this role — all already present in your resume.",
      section: "skills",
      entryLabel: null
    });
  }
  for (const i of t.bullet_diffs)
    i.is_meaningful && n.push({
      id: `${i.section}-${i.entry_label ?? n.length}`,
      title: A0(i.section, i.entry_label),
      badge: (i.section === "summary", "Rewritten"),
      original: i.original,
      tailored: i.tailored,
      why: i.reason,
      section: i.section,
      entryLabel: i.entry_label
    });
  return n.map((i, o) => ({ ...i, number: o + 1 }));
}
function iu(e, t, n, r, l) {
  const i = JSON.parse(JSON.stringify(e));
  if (r.section === "summary")
    return i.summary = t.summary, i;
  if (r.section === "skills") {
    const p = t;
    return i.skills = [...p.skills], i.technical_skills = [...p.technical_skills], i;
  }
  const o = r.original, u = r.entryLabel || "", s = u.match(/^experience\[(\d+)\].*::bullet\[(\d+)\]$/);
  if (s) {
    const [, p, d] = s;
    return i.experience[Number(p)] && (i.experience[Number(p)].bullets[Number(d)] = o), i;
  }
  const c = u.match(/^projects\[(\d+)\].*::bullet\[(\d+)\]$/);
  if (c) {
    const [, p, d] = c;
    return i.projects[Number(p)] && (i.projects[Number(p)].bullets[Number(d)] = o), i;
  }
  return i;
}
const B0 = {
  Rewritten: "bg-slate-100 text-slate-600",
  Added: "bg-emerald-50 text-emerald-700",
  Improved: "bg-brand-50 text-brand-700"
};
function V0(e) {
  return new Set(e.map((t) => t.section)).size;
}
function W0({
  session: e,
  diff: t,
  onBack: n,
  onOpenDownload: r
}) {
  var N, g;
  const { updateEditedResume: l } = Ue(), i = k.useMemo(() => ef(e, t), [e, t]), [o, u] = k.useState(((N = i[0]) == null ? void 0 : N.id) ?? null), [s, c] = k.useState({}), p = e.resume_analysis, d = e.generated_resume, m = i.find((f) => f.id === o) ?? i[0] ?? null, h = k.useMemo(() => {
    if (!d) return null;
    let f = d;
    for (const v of i)
      s[v.id] === "original" && p && (f = iu(f, p, d, v));
    return f;
  }, [i, s, d, p]), y = ((g = e.match_analysis) == null ? void 0 : g.matched.length) ?? 0, x = async (f, v) => {
    if (!p || !d) return;
    const w = { ...s, [f.id]: v };
    c(w);
    let j = d;
    for (const S of i)
      w[S.id] === "original" && (j = iu(j, p, d, S));
    await l(j);
  };
  return !p || !d || !h ? null : /* @__PURE__ */ a.jsxs("div", { className: "space-y-5", children: [
    /* @__PURE__ */ a.jsxs("div", { className: "flex flex-wrap items-start justify-between gap-3", children: [
      /* @__PURE__ */ a.jsxs("div", { children: [
        /* @__PURE__ */ a.jsxs("button", { className: "mb-1 flex items-center gap-1 text-xs font-medium text-slate-400 hover:text-slate-600", onClick: n, children: [
          /* @__PURE__ */ a.jsx(Na, { size: 13 }),
          " Back to resume"
        ] }),
        /* @__PURE__ */ a.jsx("h1", { className: "text-2xl font-bold text-slate-900", children: "What we improved" }),
        /* @__PURE__ */ a.jsx("p", { className: "text-sm text-slate-500", children: "Review the changes made to better align your resume with this role." })
      ] }),
      /* @__PURE__ */ a.jsxs("button", { className: "btn-primary", onClick: r, children: [
        /* @__PURE__ */ a.jsx(Bt, { size: 14 }),
        " Download"
      ] })
    ] }),
    /* @__PURE__ */ a.jsxs("div", { className: "flex flex-wrap gap-3", children: [
      /* @__PURE__ */ a.jsxs("div", { className: "stat-chip", children: [
        /* @__PURE__ */ a.jsx("span", { className: "text-base font-bold text-slate-800", children: i.length }),
        " changes"
      ] }),
      /* @__PURE__ */ a.jsxs("div", { className: "stat-chip", children: [
        /* @__PURE__ */ a.jsx("span", { className: "text-base font-bold text-slate-800", children: V0(i) }),
        " sections improved"
      ] }),
      /* @__PURE__ */ a.jsxs("div", { className: "stat-chip", children: [
        /* @__PURE__ */ a.jsx("span", { className: "text-base font-bold text-slate-800", children: y }),
        " job requirements addressed"
      ] })
    ] }),
    /* @__PURE__ */ a.jsxs("div", { className: "flex items-start gap-2 rounded-xl border border-brand-100 bg-brand-50 px-4 py-3 text-sm text-brand-800", children: [
      /* @__PURE__ */ a.jsx(we, { size: 16, className: "mt-0.5 shrink-0" }),
      /* @__PURE__ */ a.jsxs("div", { children: [
        /* @__PURE__ */ a.jsx("p", { className: "font-medium", children: "We don't add experience you don't have." }),
        /* @__PURE__ */ a.jsx("p", { className: "text-xs text-brand-700/80", children: "AI suggestions are based on your existing resume and the job description. Review every change before applying." })
      ] })
    ] }),
    i.length === 0 ? /* @__PURE__ */ a.jsx("div", { className: "card p-8 text-center text-sm text-slate-500", children: "No meaningful wording changes were made — the tailored resume mostly reordered and reprioritized existing content." }) : /* @__PURE__ */ a.jsxs("div", { className: "grid gap-4 lg:grid-cols-2", children: [
      /* @__PURE__ */ a.jsx("div", { className: "max-h-[70vh] space-y-3 overflow-y-auto pr-1", children: i.map((f) => /* @__PURE__ */ a.jsxs(
        "button",
        {
          onClick: () => u(f.id),
          className: me(
            "w-full rounded-xl border p-4 text-left transition-colors",
            (m == null ? void 0 : m.id) === f.id ? "border-brand-400 ring-1 ring-brand-300" : "border-slate-200 hover:border-slate-300"
          ),
          children: [
            /* @__PURE__ */ a.jsxs("div", { className: "mb-1 flex items-center justify-between", children: [
              /* @__PURE__ */ a.jsxs("span", { className: "text-xs font-semibold text-slate-400", children: [
                String(f.number).padStart(2, "0"),
                "  ",
                f.title
              ] }),
              /* @__PURE__ */ a.jsx("span", { className: me("badge", B0[f.badge]), children: f.badge })
            ] }),
            /* @__PURE__ */ a.jsx("p", { className: "text-xs text-slate-400 line-through", children: ou(f.original, 90) }),
            /* @__PURE__ */ a.jsxs("p", { className: "flex items-start gap-1 text-xs text-slate-700", children: [
              /* @__PURE__ */ a.jsx(Ea, { size: 11, className: "mt-0.5 shrink-0 text-slate-400" }),
              ou(f.tailored, 90)
            ] }),
            f.why && /* @__PURE__ */ a.jsxs("p", { className: "mt-1.5 text-xs text-slate-400", children: [
              "Why: ",
              f.why
            ] })
          ]
        },
        f.id
      )) }),
      /* @__PURE__ */ a.jsxs("div", { className: "space-y-4", children: [
        m && /* @__PURE__ */ a.jsxs("div", { className: "card p-4", children: [
          /* @__PURE__ */ a.jsxs("div", { className: "mb-3 flex items-center justify-between", children: [
            /* @__PURE__ */ a.jsxs("p", { className: "flex items-center gap-1.5 text-sm font-semibold text-slate-800", children: [
              /* @__PURE__ */ a.jsx(we, { size: 14, className: "text-brand-500" }),
              " ",
              m.title
            ] }),
            /* @__PURE__ */ a.jsxs("div", { className: "flex overflow-hidden rounded-lg border border-slate-200", children: [
              /* @__PURE__ */ a.jsx(
                "button",
                {
                  className: me(
                    "px-3 py-1.5 text-xs font-medium",
                    (s[m.id] ?? "tailored") === "original" ? "bg-slate-100 text-slate-700" : "bg-white text-slate-500"
                  ),
                  onClick: () => x(m, "original"),
                  children: "Keep original"
                }
              ),
              /* @__PURE__ */ a.jsxs(
                "button",
                {
                  className: me(
                    "flex items-center gap-1 px-3 py-1.5 text-xs font-medium",
                    (s[m.id] ?? "tailored") === "tailored" ? "bg-brand-600 text-white" : "bg-white text-slate-500"
                  ),
                  onClick: () => x(m, "tailored"),
                  children: [
                    /* @__PURE__ */ a.jsx(Ca, { size: 12 }),
                    " Keep change"
                  ]
                }
              )
            ] })
          ] }),
          /* @__PURE__ */ a.jsxs("div", { className: "grid gap-2 sm:grid-cols-2", children: [
            /* @__PURE__ */ a.jsxs("div", { className: "rounded-lg bg-slate-50 p-3", children: [
              /* @__PURE__ */ a.jsx("p", { className: "mb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400", children: "Original" }),
              /* @__PURE__ */ a.jsx("p", { className: "text-xs text-slate-600", children: m.original })
            ] }),
            /* @__PURE__ */ a.jsxs("div", { className: "rounded-lg bg-brand-50 p-3", children: [
              /* @__PURE__ */ a.jsx("p", { className: "mb-1 text-[10px] font-semibold uppercase tracking-wide text-brand-500", children: "AI version" }),
              /* @__PURE__ */ a.jsx("p", { className: "text-xs text-brand-800", children: m.tailored })
            ] })
          ] })
        ] }),
        /* @__PURE__ */ a.jsx(
          mt,
          {
            resume: h,
            highlight: m ? { section: m.section, entryLabel: m.entryLabel } : void 0
          }
        )
      ] })
    ] }),
    e.match_analysis && /* @__PURE__ */ a.jsx(H0, { match: e.match_analysis })
  ] });
}
function ou(e, t) {
  return e.length > t ? `${e.slice(0, t)}…` : e;
}
function H0({ match: e }) {
  return /* @__PURE__ */ a.jsxs("details", { className: "card p-5", children: [
    /* @__PURE__ */ a.jsx("summary", { className: "cursor-pointer text-sm font-semibold text-slate-800", children: "Job requirement coverage" }),
    /* @__PURE__ */ a.jsxs("div", { className: "mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4", children: [
      /* @__PURE__ */ a.jsx(Hr, { title: "Matched", items: e.matched, icon: /* @__PURE__ */ a.jsx(Ca, { size: 14 }), tone: "text-emerald-700" }),
      /* @__PURE__ */ a.jsx(Hr, { title: "Partially matched", items: e.partially_matched, icon: /* @__PURE__ */ a.jsx(Hh, { size: 14 }), tone: "text-amber-700" }),
      /* @__PURE__ */ a.jsx(Hr, { title: "Missing", items: e.missing, icon: /* @__PURE__ */ a.jsx(Wh, { size: 14 }), tone: "text-slate-600" }),
      /* @__PURE__ */ a.jsx(Hr, { title: "Unsupported (not added)", items: e.unsupported, icon: /* @__PURE__ */ a.jsx(Bh, { size: 14 }), tone: "text-red-600" })
    ] })
  ] });
}
function Hr({ title: e, items: t, icon: n, tone: r }) {
  return /* @__PURE__ */ a.jsxs("div", { children: [
    /* @__PURE__ */ a.jsxs("p", { className: me("mb-2 flex items-center gap-1.5 text-xs font-semibold", r), children: [
      n,
      " ",
      e,
      " ",
      /* @__PURE__ */ a.jsxs("span", { className: "text-slate-400", children: [
        "(",
        t.length,
        ")"
      ] })
    ] }),
    /* @__PURE__ */ a.jsxs("ul", { className: "space-y-1", children: [
      t.slice(0, 6).map((l, i) => /* @__PURE__ */ a.jsx("li", { className: "text-xs text-slate-500", children: l.requirement }, i)),
      t.length === 0 && /* @__PURE__ */ a.jsx("li", { className: "text-xs text-slate-300", children: "None" })
    ] })
  ] });
}
function Q0({ sessionId: e, onClose: t }) {
  const n = (r) => {
    K.downloadExport(e, r).catch((l) => alert(l instanceof Error ? l.message : "Download failed"));
  };
  return /* @__PURE__ */ a.jsx("div", { className: "fixed inset-0 z-20 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm", onClick: t, children: /* @__PURE__ */ a.jsxs("div", { className: "w-full max-w-sm card p-5", onClick: (r) => r.stopPropagation(), children: [
    /* @__PURE__ */ a.jsxs("div", { className: "mb-4 flex items-start justify-between", children: [
      /* @__PURE__ */ a.jsxs("div", { children: [
        /* @__PURE__ */ a.jsx("h3", { className: "font-semibold text-slate-800", children: "Ready to download" }),
        /* @__PURE__ */ a.jsx("p", { className: "text-xs text-slate-500", children: "Your tailored resume is formatted and ready to use." })
      ] }),
      /* @__PURE__ */ a.jsx("button", { className: "rounded p-1 text-slate-400 hover:bg-slate-100", onClick: t, children: /* @__PURE__ */ a.jsx(Bd, { size: 16 }) })
    ] }),
    /* @__PURE__ */ a.jsxs("div", { className: "space-y-2", children: [
      /* @__PURE__ */ a.jsxs("div", { className: "flex items-center justify-between rounded-xl border border-slate-200 p-3", children: [
        /* @__PURE__ */ a.jsxs("div", { className: "flex items-center gap-2", children: [
          /* @__PURE__ */ a.jsx(er, { size: 18, className: "text-brand-600" }),
          /* @__PURE__ */ a.jsxs("div", { children: [
            /* @__PURE__ */ a.jsx("p", { className: "text-sm font-medium text-slate-800", children: "PDF" }),
            /* @__PURE__ */ a.jsx("p", { className: "text-xs text-slate-400", children: "Best for applications" })
          ] })
        ] }),
        /* @__PURE__ */ a.jsxs("button", { className: "btn-primary btn-sm", onClick: () => n("pdf"), children: [
          /* @__PURE__ */ a.jsx(Bt, { size: 12 }),
          " Download PDF"
        ] })
      ] }),
      /* @__PURE__ */ a.jsxs("div", { className: "flex items-center justify-between rounded-xl border border-slate-200 p-3", children: [
        /* @__PURE__ */ a.jsxs("div", { className: "flex items-center gap-2", children: [
          /* @__PURE__ */ a.jsx(er, { size: 18, className: "text-brand-600" }),
          /* @__PURE__ */ a.jsxs("div", { children: [
            /* @__PURE__ */ a.jsx("p", { className: "text-sm font-medium text-slate-800", children: "DOCX" }),
            /* @__PURE__ */ a.jsx("p", { className: "text-xs text-slate-400", children: "Best if you want to make final edits" })
          ] })
        ] }),
        /* @__PURE__ */ a.jsxs("button", { className: "btn-secondary btn-sm", onClick: () => n("docx"), children: [
          /* @__PURE__ */ a.jsx(Bt, { size: 12 }),
          " Export DOCX"
        ] })
      ] })
    ] }),
    /* @__PURE__ */ a.jsx("p", { className: "mt-4 text-center text-xs text-slate-400", children: "Your original resume remains unchanged." })
  ] }) });
}
function K0({ original: e, tailored: t, mode: n, onModeChange: r, onClose: l, onDownload: i }) {
  return k.useEffect(() => {
    var s, c;
    (c = (s = document.documentElement).requestFullscreen) == null || c.call(s).catch(() => {
    });
    const o = () => {
      document.fullscreenElement || l();
    }, u = (p) => {
      p.key === "Escape" && l();
    };
    return document.addEventListener("fullscreenchange", o), document.addEventListener("keydown", u), () => {
      var p;
      document.removeEventListener("fullscreenchange", o), document.removeEventListener("keydown", u), document.fullscreenElement && ((p = document.exitFullscreen) == null || p.call(document).catch(() => {
      }));
    };
  }, [l]), /* @__PURE__ */ a.jsxs("div", { className: "fixed inset-0 z-30 flex flex-col bg-slate-50", children: [
    /* @__PURE__ */ a.jsx("div", { className: "page-backdrop" }),
    /* @__PURE__ */ a.jsxs("div", { className: "relative z-10 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white/80 px-6 py-3 backdrop-blur", children: [
      /* @__PURE__ */ a.jsxs("button", { className: "btn-ghost btn-sm", onClick: l, children: [
        /* @__PURE__ */ a.jsx(Gh, { size: 13 }),
        " Exit full screen"
      ] }),
      /* @__PURE__ */ a.jsx("div", { className: "flex overflow-hidden rounded-lg border border-slate-200 text-xs font-medium", children: ["original", "tailored", "side-by-side"].map((o) => /* @__PURE__ */ a.jsx(
        "button",
        {
          onClick: () => r(o),
          className: `px-3 py-1.5 ${n === o ? "bg-brand-600 text-white" : "bg-white text-slate-500 hover:bg-slate-50"}`,
          children: o === "side-by-side" ? "Side-by-side" : o.charAt(0).toUpperCase() + o.slice(1)
        },
        o
      )) }),
      /* @__PURE__ */ a.jsxs("button", { className: "btn-primary btn-sm", onClick: i, children: [
        /* @__PURE__ */ a.jsx(Bt, { size: 13 }),
        " Download"
      ] })
    ] }),
    /* @__PURE__ */ a.jsx("div", { className: "relative z-10 flex-1 overflow-y-auto px-6 py-6", children: n === "side-by-side" ? /* @__PURE__ */ a.jsxs("div", { className: "mx-auto grid max-w-[1600px] gap-6 lg:grid-cols-2", children: [
      /* @__PURE__ */ a.jsxs("div", { children: [
        /* @__PURE__ */ a.jsx("p", { className: "mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400", children: "Original resume" }),
        e && /* @__PURE__ */ a.jsx(mt, { resume: e, scale: "large" })
      ] }),
      /* @__PURE__ */ a.jsxs("div", { children: [
        /* @__PURE__ */ a.jsx("p", { className: "mb-2 text-xs font-semibold uppercase tracking-wide text-brand-600", children: "Tailored resume" }),
        /* @__PURE__ */ a.jsx(mt, { resume: t, scale: "large" })
      ] })
    ] }) : /* @__PURE__ */ a.jsx("div", { className: "mx-auto max-w-4xl", children: /* @__PURE__ */ a.jsx(mt, { resume: n === "original" ? e : t, scale: "large" }) }) })
  ] });
}
const Rt = {
  summary: "Professional Summary",
  skills: "Skills",
  experience: "Experience",
  projects: "Projects",
  education: "Education",
  certifications: "Certifications",
  awards: "Awards"
};
function De(e, t, n) {
  const r = [...e];
  return r[t] = n, r;
}
function tf(e, t) {
  return e.filter((n, r) => r !== t);
}
function Y0({
  resume: e,
  onChange: t,
  onRegenerateSummary: n,
  onRegenerateSkills: r,
  onRegenerateBullet: l,
  regenerating: i
}) {
  const o = (s, c) => {
    const p = [...e.section_order], d = s + c;
    d < 0 || d >= p.length || ([p[s], p[d]] = [p[d], p[s]], t({ ...e, section_order: p }));
  }, u = (s, c) => {
    const p = /* @__PURE__ */ a.jsxs("div", { className: "flex items-center gap-1", children: [
      /* @__PURE__ */ a.jsx("button", { className: "rounded p-1 text-slate-400 hover:bg-slate-100", onClick: () => o(c, -1), title: "Move up", children: /* @__PURE__ */ a.jsx(Ah, { size: 14 }) }),
      /* @__PURE__ */ a.jsx("button", { className: "rounded p-1 text-slate-400 hover:bg-slate-100", onClick: () => o(c, 1), title: "Move down", children: /* @__PURE__ */ a.jsx(Uh, { size: 14 }) })
    ] });
    return s === "summary" ? /* @__PURE__ */ a.jsxs(Mt, { title: Rt.summary, controls: p, children: [
      /* @__PURE__ */ a.jsx(
        "textarea",
        {
          className: "input min-h-[90px]",
          value: e.summary || "",
          onChange: (d) => t({ ...e, summary: d.target.value })
        }
      ),
      /* @__PURE__ */ a.jsxs("button", { className: "btn-ghost mt-2 text-xs", disabled: i, onClick: n, children: [
        /* @__PURE__ */ a.jsx(we, { size: 12 }),
        " Regenerate summary"
      ] })
    ] }, s) : s === "skills" ? /* @__PURE__ */ a.jsxs(Mt, { title: Rt.skills, controls: p, children: [
      /* @__PURE__ */ a.jsx(
        Ci,
        {
          values: [...e.technical_skills, ...e.skills.filter((d) => !e.technical_skills.includes(d))],
          onChange: (d) => t({ ...e, skills: d, technical_skills: e.technical_skills.filter((m) => d.includes(m)) })
        }
      ),
      /* @__PURE__ */ a.jsxs("button", { className: "btn-ghost mt-2 text-xs", disabled: i, onClick: r, children: [
        /* @__PURE__ */ a.jsx(we, { size: 12 }),
        " Regenerate skills prioritization"
      ] })
    ] }, s) : s === "experience" ? /* @__PURE__ */ a.jsx(Mt, { title: Rt.experience, controls: p, children: /* @__PURE__ */ a.jsx("div", { className: "space-y-5", children: e.experience.map((d, m) => /* @__PURE__ */ a.jsxs("div", { className: "rounded-lg border border-slate-200 p-3", children: [
      /* @__PURE__ */ a.jsxs("div", { className: "mb-2 grid gap-2 sm:grid-cols-2", children: [
        /* @__PURE__ */ a.jsx(
          "input",
          {
            className: "input",
            placeholder: "Title",
            value: d.title || "",
            onChange: (h) => t({ ...e, experience: De(e.experience, m, { ...d, title: h.target.value }) })
          }
        ),
        /* @__PURE__ */ a.jsx(
          "input",
          {
            className: "input",
            placeholder: "Company",
            value: d.company || "",
            onChange: (h) => t({ ...e, experience: De(e.experience, m, { ...d, company: h.target.value }) })
          }
        )
      ] }),
      /* @__PURE__ */ a.jsx("ul", { className: "space-y-2", children: d.bullets.map((h, y) => /* @__PURE__ */ a.jsxs("li", { className: "flex items-start gap-2", children: [
        /* @__PURE__ */ a.jsx(
          "textarea",
          {
            className: "input flex-1 text-sm",
            value: h,
            onChange: (x) => {
              const N = De(d.bullets, y, x.target.value);
              t({ ...e, experience: De(e.experience, m, { ...d, bullets: N }) });
            }
          }
        ),
        /* @__PURE__ */ a.jsx(
          "button",
          {
            className: "rounded p-1.5 text-brand-500 hover:bg-brand-50",
            title: "Improve this bullet",
            disabled: i,
            onClick: () => l(m, y),
            children: /* @__PURE__ */ a.jsx(we, { size: 14 })
          }
        ),
        /* @__PURE__ */ a.jsx(
          "button",
          {
            className: "rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-500",
            title: "Remove bullet",
            onClick: () => {
              const x = tf(d.bullets, y);
              t({ ...e, experience: De(e.experience, m, { ...d, bullets: x }) });
            },
            children: /* @__PURE__ */ a.jsx($d, { size: 14 })
          }
        )
      ] }, y)) }),
      /* @__PURE__ */ a.jsxs(
        "button",
        {
          className: "btn-ghost mt-2 text-xs",
          onClick: () => {
            const h = [...d.bullets, ""];
            t({ ...e, experience: De(e.experience, m, { ...d, bullets: h }) });
          },
          children: [
            /* @__PURE__ */ a.jsx(Fd, { size: 12 }),
            " Add bullet"
          ]
        }
      )
    ] }, m)) }) }, s) : s === "projects" && e.projects.length > 0 ? /* @__PURE__ */ a.jsx(Mt, { title: Rt.projects, controls: p, children: /* @__PURE__ */ a.jsx("div", { className: "space-y-4", children: e.projects.map((d, m) => /* @__PURE__ */ a.jsxs("div", { className: "rounded-lg border border-slate-200 p-3", children: [
      /* @__PURE__ */ a.jsx(
        "input",
        {
          className: "input mb-2",
          value: d.name || "",
          onChange: (h) => t({ ...e, projects: De(e.projects, m, { ...d, name: h.target.value }) })
        }
      ),
      /* @__PURE__ */ a.jsx("ul", { className: "space-y-2", children: d.bullets.map((h, y) => /* @__PURE__ */ a.jsx("li", { children: /* @__PURE__ */ a.jsx(
        "textarea",
        {
          className: "input text-sm",
          value: h,
          onChange: (x) => {
            const N = De(d.bullets, y, x.target.value);
            t({ ...e, projects: De(e.projects, m, { ...d, bullets: N }) });
          }
        }
      ) }, y)) })
    ] }, m)) }) }, s) : s === "education" && e.education.length > 0 ? /* @__PURE__ */ a.jsx(Mt, { title: Rt.education, controls: p, children: e.education.map((d, m) => /* @__PURE__ */ a.jsxs("div", { className: "mb-2 grid gap-2 sm:grid-cols-2", children: [
      /* @__PURE__ */ a.jsx(
        "input",
        {
          className: "input",
          value: d.degree || "",
          onChange: (h) => t({ ...e, education: De(e.education, m, { ...d, degree: h.target.value }) })
        }
      ),
      /* @__PURE__ */ a.jsx(
        "input",
        {
          className: "input",
          value: d.institution || "",
          onChange: (h) => t({ ...e, education: De(e.education, m, { ...d, institution: h.target.value }) })
        }
      )
    ] }, m)) }, s) : s === "certifications" && e.certifications.length > 0 ? /* @__PURE__ */ a.jsx(Mt, { title: Rt.certifications, controls: p, children: /* @__PURE__ */ a.jsx(Ci, { values: e.certifications, onChange: (d) => t({ ...e, certifications: d }) }) }, s) : s === "awards" && e.awards.length > 0 ? /* @__PURE__ */ a.jsx(Mt, { title: Rt.awards, controls: p, children: /* @__PURE__ */ a.jsx(Ci, { values: e.awards, onChange: (d) => t({ ...e, awards: d }) }) }, s) : null;
  };
  return /* @__PURE__ */ a.jsxs("div", { className: "space-y-4", children: [
    /* @__PURE__ */ a.jsxs("div", { className: "card p-5", children: [
      /* @__PURE__ */ a.jsx("h2", { className: "mb-3 font-semibold text-slate-800", children: "Contact" }),
      /* @__PURE__ */ a.jsxs("div", { className: "grid gap-2 sm:grid-cols-2", children: [
        /* @__PURE__ */ a.jsx(
          "input",
          {
            className: "input",
            placeholder: "Name",
            value: e.contact.name || "",
            onChange: (s) => t({ ...e, contact: { ...e.contact, name: s.target.value } })
          }
        ),
        /* @__PURE__ */ a.jsx(
          "input",
          {
            className: "input",
            placeholder: "Email",
            value: e.contact.email || "",
            onChange: (s) => t({ ...e, contact: { ...e.contact, email: s.target.value } })
          }
        ),
        /* @__PURE__ */ a.jsx(
          "input",
          {
            className: "input",
            placeholder: "Phone",
            value: e.contact.phone || "",
            onChange: (s) => t({ ...e, contact: { ...e.contact, phone: s.target.value } })
          }
        ),
        /* @__PURE__ */ a.jsx(
          "input",
          {
            className: "input",
            placeholder: "Location",
            value: e.contact.location || "",
            onChange: (s) => t({ ...e, contact: { ...e.contact, location: s.target.value } })
          }
        )
      ] })
    ] }),
    e.section_order.map((s, c) => u(s, c))
  ] });
}
function Mt({ title: e, controls: t, children: n }) {
  return /* @__PURE__ */ a.jsxs("div", { className: "card p-5", children: [
    /* @__PURE__ */ a.jsxs("div", { className: "mb-3 flex items-center justify-between", children: [
      /* @__PURE__ */ a.jsx("h2", { className: "font-semibold text-slate-800", children: e }),
      t
    ] }),
    n
  ] });
}
function Ci({ values: e, onChange: t }) {
  return /* @__PURE__ */ a.jsx("div", { className: "flex flex-wrap gap-2", children: e.map((n, r) => /* @__PURE__ */ a.jsxs("span", { className: "badge border border-slate-200 bg-slate-50 text-slate-700", children: [
    n,
    /* @__PURE__ */ a.jsx("button", { className: "text-slate-400 hover:text-red-500", onClick: () => t(tf(e, r)), children: "×" })
  ] }, r)) });
}
function X0() {
  var C, z;
  const { session: e, updateEditedResume: t, resetEdits: n, regenerate: r, loading: l } = Ue(), [i, o] = k.useState("compare"), [u, s] = k.useState("side-by-side"), [c, p] = k.useState(!1), [d, m] = k.useState(!1), [h, y] = k.useState(null), [x, N] = k.useState((e == null ? void 0 : e.edited_resume) ?? null), [g, f] = k.useState(!1);
  k.useEffect(() => {
    e && K.getDiff(e.id).then(y);
  }, [e == null ? void 0 : e.id, e == null ? void 0 : e.change_set]), k.useEffect(() => {
    N((e == null ? void 0 : e.edited_resume) ?? null), f(!1);
  }, [e == null ? void 0 : e.edited_resume]);
  const v = k.useMemo(() => e && h ? ef(e, h).length : 0, [e, h]);
  if (!(e != null && e.generated_resume) || !(e != null && e.edited_resume)) return null;
  const w = ((C = e.jd_analysis) == null ? void 0 : C.job_title) || "this role", j = (z = e.jd_analysis) == null ? void 0 : z.company, S = async () => {
    x && await t(x), f(!1), o("compare");
  };
  return /* @__PURE__ */ a.jsxs("div", { className: "space-y-6 pt-4", children: [
    i !== "edit" && i !== "changes" && /* @__PURE__ */ a.jsxs("div", { className: "flex flex-wrap items-start justify-between gap-3", children: [
      /* @__PURE__ */ a.jsxs("div", { children: [
        /* @__PURE__ */ a.jsx("h1", { className: "text-2xl font-bold text-slate-900", children: i === "preview" ? "Final preview" : "Your tailored resume is ready" }),
        /* @__PURE__ */ a.jsx("p", { className: "text-sm text-slate-500", children: i === "preview" ? "This is how your resume will look when exported." : `Built for the ${w} role${j ? ` at ${j}` : ""}.` })
      ] }),
      /* @__PURE__ */ a.jsxs("div", { className: "flex flex-wrap gap-2", children: [
        /* @__PURE__ */ a.jsxs("button", { className: "btn-secondary btn-sm", onClick: () => o("edit"), children: [
          /* @__PURE__ */ a.jsx(Qh, { size: 13 }),
          " Edit"
        ] }),
        i === "preview" ? /* @__PURE__ */ a.jsxs(a.Fragment, { children: [
          /* @__PURE__ */ a.jsxs(
            "button",
            {
              className: "btn-secondary btn-sm",
              onClick: () => {
                s("tailored"), m(!0);
              },
              children: [
                /* @__PURE__ */ a.jsx(Js, { size: 13 }),
                " Expand"
              ]
            }
          ),
          /* @__PURE__ */ a.jsxs("button", { className: "btn-secondary btn-sm", onClick: () => o("changes"), children: [
            /* @__PURE__ */ a.jsx(we, { size: 13 }),
            " See Changes"
          ] }),
          /* @__PURE__ */ a.jsxs("button", { className: "btn-secondary btn-sm", onClick: () => K.downloadExport(e.id, "docx").catch((L) => alert(L instanceof Error ? L.message : "Download failed")), children: [
            /* @__PURE__ */ a.jsx(Bt, { size: 13 }),
            " Export DOCX"
          ] }),
          /* @__PURE__ */ a.jsxs("button", { className: "btn-primary btn-sm", onClick: () => K.downloadExport(e.id, "pdf").catch((L) => alert(L instanceof Error ? L.message : "Download failed")), children: [
            /* @__PURE__ */ a.jsx(Bt, { size: 13 }),
            " Download PDF"
          ] })
        ] }) : /* @__PURE__ */ a.jsxs(a.Fragment, { children: [
          /* @__PURE__ */ a.jsxs("button", { className: "btn-secondary btn-sm", onClick: () => o("preview"), children: [
            /* @__PURE__ */ a.jsx(Jh, { size: 13 }),
            " Preview"
          ] }),
          /* @__PURE__ */ a.jsxs("button", { className: "btn-secondary btn-sm", onClick: () => o("changes"), children: [
            /* @__PURE__ */ a.jsx(we, { size: 13 }),
            " See Changes"
          ] }),
          /* @__PURE__ */ a.jsxs("button", { className: "btn-primary btn-sm", onClick: () => p(!0), children: [
            /* @__PURE__ */ a.jsx(Bt, { size: 13 }),
            " Download"
          ] })
        ] })
      ] })
    ] }),
    (i === "compare" || i === "preview") && /* @__PURE__ */ a.jsxs("div", { className: "grid grid-cols-3 gap-2 sm:gap-3", children: [
      /* @__PURE__ */ a.jsx(
        _i,
        {
          icon: Zh,
          tone: "bg-brand-50 text-brand-600",
          value: e.match_analysis ? `${Math.round(e.match_analysis.overall_match_score)}%` : "—",
          label: "Overall match"
        }
      ),
      /* @__PURE__ */ a.jsx(
        _i,
        {
          icon: Yh,
          tone: "bg-teal-50 text-teal-600",
          value: e.match_analysis ? `${Math.round(e.match_analysis.required_coverage_pct)}%` : "—",
          label: "Required coverage"
        }
      ),
      /* @__PURE__ */ a.jsx(
        _i,
        {
          icon: _a,
          tone: "bg-accent-50 text-accent-600",
          value: e.ats_validation_generated ? `${Math.round(e.ats_validation_generated.overall_compatibility_score)}%` : "—",
          label: "ATS compatibility"
        }
      )
    ] }),
    i === "compare" && /* @__PURE__ */ a.jsxs(a.Fragment, { children: [
      /* @__PURE__ */ a.jsxs("div", { className: "flex flex-wrap items-center justify-between gap-2", children: [
        /* @__PURE__ */ a.jsxs("button", { className: "badge border border-slate-200 bg-white text-slate-500 hover:border-slate-300", onClick: () => o("changes"), children: [
          /* @__PURE__ */ a.jsx(we, { size: 12, className: "text-brand-500" }),
          " ",
          v,
          " improvements made · ",
          /* @__PURE__ */ a.jsx("span", { className: "text-brand-600", children: "See Changes" })
        ] }),
        /* @__PURE__ */ a.jsxs("div", { className: "flex items-center gap-2", children: [
          /* @__PURE__ */ a.jsx("div", { className: "flex overflow-hidden rounded-lg border border-slate-200 text-xs font-medium", children: ["original", "tailored", "side-by-side"].map((L) => /* @__PURE__ */ a.jsx(
            "button",
            {
              onClick: () => s(L),
              className: `px-3 py-1.5 ${u === L ? "bg-brand-600 text-white" : "bg-white text-slate-500 hover:bg-slate-50"}`,
              children: L === "side-by-side" ? "Side-by-side" : L.charAt(0).toUpperCase() + L.slice(1)
            },
            L
          )) }),
          /* @__PURE__ */ a.jsxs(
            "button",
            {
              className: "btn-secondary btn-sm",
              onClick: () => m(!0),
              title: "Expand to full screen",
              children: [
                /* @__PURE__ */ a.jsx(Js, { size: 13 }),
                " Expand"
              ]
            }
          )
        ] })
      ] }),
      u === "side-by-side" ? /* @__PURE__ */ a.jsxs("div", { className: "grid gap-6 lg:grid-cols-2", children: [
        /* @__PURE__ */ a.jsxs("div", { children: [
          /* @__PURE__ */ a.jsx("p", { className: "mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400", children: "Original resume" }),
          e.resume_analysis && /* @__PURE__ */ a.jsx(mt, { resume: e.resume_analysis, scale: "large" })
        ] }),
        /* @__PURE__ */ a.jsxs("div", { children: [
          /* @__PURE__ */ a.jsx("p", { className: "mb-2 text-xs font-semibold uppercase tracking-wide text-brand-600", children: "Tailored resume" }),
          /* @__PURE__ */ a.jsx(mt, { resume: e.edited_resume, scale: "large" })
        ] })
      ] }) : /* @__PURE__ */ a.jsx("div", { className: "mx-auto w-full", children: /* @__PURE__ */ a.jsx(mt, { resume: u === "original" ? e.resume_analysis : e.edited_resume, scale: "large" }) })
    ] }),
    i === "preview" && /* @__PURE__ */ a.jsx("div", { className: "mx-auto w-full max-w-4xl", children: /* @__PURE__ */ a.jsx(mt, { resume: e.edited_resume, scale: "large" }) }),
    i === "edit" && x && /* @__PURE__ */ a.jsxs("div", { className: "space-y-4", children: [
      /* @__PURE__ */ a.jsxs("div", { className: "flex items-center justify-between", children: [
        /* @__PURE__ */ a.jsxs("div", { children: [
          /* @__PURE__ */ a.jsx("h1", { className: "text-2xl font-bold text-slate-900", children: "Edit your resume" }),
          /* @__PURE__ */ a.jsx("p", { className: "text-sm text-slate-500", children: "Fine-tune anything before exporting." })
        ] }),
        /* @__PURE__ */ a.jsxs("div", { className: "flex gap-2", children: [
          /* @__PURE__ */ a.jsx("button", { className: "btn-secondary", onClick: () => o("compare"), children: "Cancel" }),
          /* @__PURE__ */ a.jsx("button", { className: "btn-primary", onClick: S, disabled: l || !g, children: "Save & return" })
        ] })
      ] }),
      /* @__PURE__ */ a.jsx(
        Y0,
        {
          resume: x,
          onChange: (L) => {
            N(L), f(!0);
          },
          regenerating: l,
          onRegenerateSummary: () => r({ target: "summary" }),
          onRegenerateSkills: () => r({ target: "skills" }),
          onRegenerateBullet: (L, R) => r({ target: "bullet", entry_index: L, bullet_index: R })
        }
      ),
      /* @__PURE__ */ a.jsx("div", { className: "flex justify-end gap-2", children: /* @__PURE__ */ a.jsx("button", { className: "btn-secondary", onClick: () => n(), children: "Restore generated version" }) })
    ] }),
    i === "changes" && (h ? /* @__PURE__ */ a.jsx(W0, { session: e, diff: h, onBack: () => o("compare"), onOpenDownload: () => p(!0) }) : /* @__PURE__ */ a.jsx(Zd, { label: "Loading changes..." })),
    c && /* @__PURE__ */ a.jsx(Q0, { sessionId: e.id, onClose: () => p(!1) }),
    d && /* @__PURE__ */ a.jsx(
      K0,
      {
        original: e.resume_analysis,
        tailored: e.edited_resume,
        mode: u,
        onModeChange: s,
        onClose: () => m(!1),
        onDownload: () => p(!0)
      }
    )
  ] });
}
function _i({ icon: e, tone: t, value: n, label: r }) {
  return /* @__PURE__ */ a.jsxs("div", { className: "card flex items-center gap-3 px-3 py-3 sm:px-4", children: [
    /* @__PURE__ */ a.jsx("span", { className: `icon-badge shrink-0 ${t}`, children: /* @__PURE__ */ a.jsx(e, { size: 15 }) }),
    /* @__PURE__ */ a.jsxs("div", { className: "min-w-0", children: [
      /* @__PURE__ */ a.jsx("p", { className: "text-lg font-bold leading-tight text-slate-800", children: n }),
      /* @__PURE__ */ a.jsx("p", { className: "truncate text-[11px] text-slate-400", children: r })
    ] })
  ] });
}
function nf(e) {
  return e.generated_resume ? "review" : e.resume_raw_text && e.jd_raw_text ? "processing" : "job";
}
function au(e) {
  return e ? No.indexOf(nf(e)) : 0;
}
function J0() {
  const { sessionId: e, step: t } = zd(), n = Nr(), { session: r, loadSession: l } = Ue();
  if (k.useEffect(() => {
    e && (r == null ? void 0 : r.id) !== e && l(e).then(() => {
      const s = Ue.getState().session;
      if (s && s.id === e && t === "job") {
        const c = nf(s);
        c !== "job" && n(`/session/${e}/${c}`, { replace: !0 });
      }
    });
  }, [e]), !e) return null;
  const i = t || "job", o = No.indexOf(i);
  if (!r || r.id !== e)
    return /* @__PURE__ */ a.jsx(tu, { children: /* @__PURE__ */ a.jsx(Zd, { label: "Loading session..." }) });
  if (o > au(r))
    return n(`/session/${e}/${No[au(r)]}`, { replace: !0 }), null;
  const u = (s) => n(`/session/${e}/${s}`);
  return /* @__PURE__ */ a.jsxs(tu, { wide: i === "review", children: [
    i === "job" && /* @__PURE__ */ a.jsx(F0, { onNext: () => u("processing") }),
    i === "processing" && /* @__PURE__ */ a.jsx($0, { onDone: () => u("review"), onBack: () => u("job") }),
    i === "review" && /* @__PURE__ */ a.jsx(X0, {})
  ] });
}
function G0() {
  return /* @__PURE__ */ a.jsxs(Ch, { children: [
    /* @__PURE__ */ a.jsx(Wn, { path: "/", element: /* @__PURE__ */ a.jsx(o0, {}) }),
    /* @__PURE__ */ a.jsx(Wn, { path: "/session/:sessionId", element: /* @__PURE__ */ a.jsx(Qs, { to: "job", replace: !0 }) }),
    /* @__PURE__ */ a.jsx(Wn, { path: "/session/:sessionId/:step", element: /* @__PURE__ */ a.jsx(J0, {}) }),
    /* @__PURE__ */ a.jsx(Wn, { path: "*", element: /* @__PURE__ */ a.jsx(Qs, { to: "/", replace: !0 }) })
  ] });
}
const q0 = '*,:before,:after{--tw-border-spacing-x: 0;--tw-border-spacing-y: 0;--tw-translate-x: 0;--tw-translate-y: 0;--tw-rotate: 0;--tw-skew-x: 0;--tw-skew-y: 0;--tw-scale-x: 1;--tw-scale-y: 1;--tw-pan-x: ;--tw-pan-y: ;--tw-pinch-zoom: ;--tw-scroll-snap-strictness: proximity;--tw-gradient-from-position: ;--tw-gradient-via-position: ;--tw-gradient-to-position: ;--tw-ordinal: ;--tw-slashed-zero: ;--tw-numeric-figure: ;--tw-numeric-spacing: ;--tw-numeric-fraction: ;--tw-ring-inset: ;--tw-ring-offset-width: 0px;--tw-ring-offset-color: #fff;--tw-ring-color: rgb(59 130 246 / .5);--tw-ring-offset-shadow: 0 0 #0000;--tw-ring-shadow: 0 0 #0000;--tw-shadow: 0 0 #0000;--tw-shadow-colored: 0 0 #0000;--tw-blur: ;--tw-brightness: ;--tw-contrast: ;--tw-grayscale: ;--tw-hue-rotate: ;--tw-invert: ;--tw-saturate: ;--tw-sepia: ;--tw-drop-shadow: ;--tw-backdrop-blur: ;--tw-backdrop-brightness: ;--tw-backdrop-contrast: ;--tw-backdrop-grayscale: ;--tw-backdrop-hue-rotate: ;--tw-backdrop-invert: ;--tw-backdrop-opacity: ;--tw-backdrop-saturate: ;--tw-backdrop-sepia: ;--tw-contain-size: ;--tw-contain-layout: ;--tw-contain-paint: ;--tw-contain-style: }::backdrop{--tw-border-spacing-x: 0;--tw-border-spacing-y: 0;--tw-translate-x: 0;--tw-translate-y: 0;--tw-rotate: 0;--tw-skew-x: 0;--tw-skew-y: 0;--tw-scale-x: 1;--tw-scale-y: 1;--tw-pan-x: ;--tw-pan-y: ;--tw-pinch-zoom: ;--tw-scroll-snap-strictness: proximity;--tw-gradient-from-position: ;--tw-gradient-via-position: ;--tw-gradient-to-position: ;--tw-ordinal: ;--tw-slashed-zero: ;--tw-numeric-figure: ;--tw-numeric-spacing: ;--tw-numeric-fraction: ;--tw-ring-inset: ;--tw-ring-offset-width: 0px;--tw-ring-offset-color: #fff;--tw-ring-color: rgb(59 130 246 / .5);--tw-ring-offset-shadow: 0 0 #0000;--tw-ring-shadow: 0 0 #0000;--tw-shadow: 0 0 #0000;--tw-shadow-colored: 0 0 #0000;--tw-blur: ;--tw-brightness: ;--tw-contrast: ;--tw-grayscale: ;--tw-hue-rotate: ;--tw-invert: ;--tw-saturate: ;--tw-sepia: ;--tw-drop-shadow: ;--tw-backdrop-blur: ;--tw-backdrop-brightness: ;--tw-backdrop-contrast: ;--tw-backdrop-grayscale: ;--tw-backdrop-hue-rotate: ;--tw-backdrop-invert: ;--tw-backdrop-opacity: ;--tw-backdrop-saturate: ;--tw-backdrop-sepia: ;--tw-contain-size: ;--tw-contain-layout: ;--tw-contain-paint: ;--tw-contain-style: }*,:before,:after{box-sizing:border-box;border-width:0;border-style:solid;border-color:#e5e7eb}:before,:after{--tw-content: ""}html,:host{line-height:1.5;-webkit-text-size-adjust:100%;-moz-tab-size:4;-o-tab-size:4;tab-size:4;font-family:Inter,ui-sans-serif,system-ui,sans-serif;font-feature-settings:normal;font-variation-settings:normal;-webkit-tap-highlight-color:transparent}body{margin:0;line-height:inherit}hr{height:0;color:inherit;border-top-width:1px}abbr:where([title]){-webkit-text-decoration:underline dotted;text-decoration:underline dotted}h1,h2,h3,h4,h5,h6{font-size:inherit;font-weight:inherit}a{color:inherit;text-decoration:inherit}b,strong{font-weight:bolder}code,kbd,samp,pre{font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,Liberation Mono,Courier New,monospace;font-feature-settings:normal;font-variation-settings:normal;font-size:1em}small{font-size:80%}sub,sup{font-size:75%;line-height:0;position:relative;vertical-align:baseline}sub{bottom:-.25em}sup{top:-.5em}table{text-indent:0;border-color:inherit;border-collapse:collapse}button,input,optgroup,select,textarea{font-family:inherit;font-feature-settings:inherit;font-variation-settings:inherit;font-size:100%;font-weight:inherit;line-height:inherit;letter-spacing:inherit;color:inherit;margin:0;padding:0}button,select{text-transform:none}button,input:where([type=button]),input:where([type=reset]),input:where([type=submit]){-webkit-appearance:button;background-color:transparent;background-image:none}:-moz-focusring{outline:auto}:-moz-ui-invalid{box-shadow:none}progress{vertical-align:baseline}::-webkit-inner-spin-button,::-webkit-outer-spin-button{height:auto}[type=search]{-webkit-appearance:textfield;outline-offset:-2px}::-webkit-search-decoration{-webkit-appearance:none}::-webkit-file-upload-button{-webkit-appearance:button;font:inherit}summary{display:list-item}blockquote,dl,dd,h1,h2,h3,h4,h5,h6,hr,figure,p,pre{margin:0}fieldset{margin:0;padding:0}legend{padding:0}ol,ul,menu{list-style:none;margin:0;padding:0}dialog{padding:0}textarea{resize:vertical}input::-moz-placeholder,textarea::-moz-placeholder{opacity:1;color:#9ca3af}input::placeholder,textarea::placeholder{opacity:1;color:#9ca3af}button,[role=button]{cursor:pointer}:disabled{cursor:default}img,svg,video,canvas,audio,iframe,embed,object{display:block;vertical-align:middle}img,video{max-width:100%;height:auto}[hidden]:where(:not([hidden=until-found])){display:none}:host{font-family:Inter,ui-sans-serif,system-ui,sans-serif;--tw-text-opacity: 1;color:rgb(15 23 42 / var(--tw-text-opacity, 1));-webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale;display:block}.container{width:100%}@media (min-width: 640px){.container{max-width:640px}}@media (min-width: 768px){.container{max-width:768px}}@media (min-width: 1024px){.container{max-width:1024px}}@media (min-width: 1280px){.container{max-width:1280px}}@media (min-width: 1536px){.container{max-width:1536px}}.card{border-radius:1rem;border-width:1px;--tw-border-opacity: 1;border-color:rgb(226 232 240 / var(--tw-border-opacity, 1));--tw-bg-opacity: 1;background-color:rgb(255 255 255 / var(--tw-bg-opacity, 1));--tw-shadow: 0 1px 2px 0 rgb(0 0 0 / .05);--tw-shadow-colored: 0 1px 2px 0 var(--tw-shadow-color);box-shadow:var(--tw-ring-offset-shadow, 0 0 #0000),var(--tw-ring-shadow, 0 0 #0000),var(--tw-shadow)}.btn{display:inline-flex;align-items:center;justify-content:center;gap:.5rem;border-radius:.75rem;padding:.5rem 1rem;font-size:.875rem;line-height:1.25rem;font-weight:500;transition-property:color,background-color,border-color,text-decoration-color,fill,stroke;transition-timing-function:cubic-bezier(.4,0,.2,1);transition-duration:.15s}.btn:disabled{cursor:not-allowed;opacity:.5}.btn-primary{display:inline-flex;align-items:center;justify-content:center;gap:.5rem;border-radius:.75rem;padding:.5rem 1rem;font-size:.875rem;line-height:1.25rem;font-weight:500;transition-property:color,background-color,border-color,text-decoration-color,fill,stroke;transition-timing-function:cubic-bezier(.4,0,.2,1);transition-duration:.15s}.btn-primary:disabled{cursor:not-allowed;opacity:.5}.btn-primary{--tw-bg-opacity: 1;background-color:rgb(23 146 92 / var(--tw-bg-opacity, 1));--tw-text-opacity: 1;color:rgb(255 255 255 / var(--tw-text-opacity, 1))}.btn-primary:hover{--tw-bg-opacity: 1;background-color:rgb(15 122 73 / var(--tw-bg-opacity, 1))}.btn-secondary{display:inline-flex;align-items:center;justify-content:center;gap:.5rem;border-radius:.75rem;padding:.5rem 1rem;font-size:.875rem;line-height:1.25rem;font-weight:500;transition-property:color,background-color,border-color,text-decoration-color,fill,stroke;transition-timing-function:cubic-bezier(.4,0,.2,1);transition-duration:.15s}.btn-secondary:disabled{cursor:not-allowed;opacity:.5}.btn-secondary{border-width:1px;--tw-border-opacity: 1;border-color:rgb(203 213 225 / var(--tw-border-opacity, 1));--tw-bg-opacity: 1;background-color:rgb(255 255 255 / var(--tw-bg-opacity, 1));--tw-text-opacity: 1;color:rgb(51 65 85 / var(--tw-text-opacity, 1))}.btn-secondary:hover{--tw-bg-opacity: 1;background-color:rgb(248 250 252 / var(--tw-bg-opacity, 1))}.btn-ghost{display:inline-flex;align-items:center;justify-content:center;gap:.5rem;border-radius:.75rem;padding:.5rem 1rem;font-size:.875rem;line-height:1.25rem;font-weight:500;transition-property:color,background-color,border-color,text-decoration-color,fill,stroke;transition-timing-function:cubic-bezier(.4,0,.2,1);transition-duration:.15s}.btn-ghost:disabled{cursor:not-allowed;opacity:.5}.btn-ghost{--tw-text-opacity: 1;color:rgb(71 85 105 / var(--tw-text-opacity, 1))}.btn-ghost:hover{--tw-bg-opacity: 1;background-color:rgb(241 245 249 / var(--tw-bg-opacity, 1))}.btn-sm{padding:.375rem .75rem;font-size:.75rem;line-height:1rem}.badge{display:inline-flex;align-items:center;gap:.25rem;border-radius:9999px;padding:.125rem .625rem;font-size:.75rem;line-height:1rem;font-weight:500}.stat-chip{display:flex;align-items:center;gap:.375rem;border-radius:.75rem;border-width:1px;--tw-border-opacity: 1;border-color:rgb(226 232 240 / var(--tw-border-opacity, 1));--tw-bg-opacity: 1;background-color:rgb(255 255 255 / var(--tw-bg-opacity, 1));padding:.625rem 1rem;font-size:.875rem;line-height:1.25rem;--tw-text-opacity: 1;color:rgb(100 116 139 / var(--tw-text-opacity, 1))}.input{width:100%;border-radius:.75rem;border-width:1px;--tw-border-opacity: 1;border-color:rgb(203 213 225 / var(--tw-border-opacity, 1));padding:.5rem .75rem;font-size:.875rem;line-height:1.25rem}.input:focus{--tw-border-opacity: 1;border-color:rgb(36 180 115 / var(--tw-border-opacity, 1));outline:2px solid transparent;outline-offset:2px;--tw-ring-offset-shadow: var(--tw-ring-inset) 0 0 0 var(--tw-ring-offset-width) var(--tw-ring-offset-color);--tw-ring-shadow: var(--tw-ring-inset) 0 0 0 calc(2px + var(--tw-ring-offset-width)) var(--tw-ring-color);box-shadow:var(--tw-ring-offset-shadow),var(--tw-ring-shadow),var(--tw-shadow, 0 0 #0000);--tw-ring-opacity: 1;--tw-ring-color: rgb(36 180 115 / var(--tw-ring-opacity, 1))}.icon-badge{display:flex;height:2.25rem;width:2.25rem;flex-shrink:0;align-items:center;justify-content:center;border-radius:.75rem}.section-eyebrow{display:flex;align-items:center;gap:.5rem;font-size:.75rem;line-height:1rem;font-weight:600;text-transform:uppercase;letter-spacing:.025em;--tw-text-opacity: 1;color:rgb(148 163 184 / var(--tw-text-opacity, 1))}.pointer-events-none{pointer-events:none}.visible{visibility:visible}.fixed{position:fixed}.absolute{position:absolute}.relative{position:relative}.inset-0{top:0;right:0;bottom:0;left:0}.right-3{right:.75rem}.top-3{top:.75rem}.z-10{z-index:10}.z-20{z-index:20}.z-30{z-index:30}.-m-1\\.5{margin:-.375rem}.mx-auto{margin-left:auto;margin-right:auto}.my-10{margin-top:2.5rem;margin-bottom:2.5rem}.-ml-1{margin-left:-.25rem}.mb-1{margin-bottom:.25rem}.mb-2{margin-bottom:.5rem}.mb-3{margin-bottom:.75rem}.mb-4{margin-bottom:1rem}.mb-5{margin-bottom:1.25rem}.ml-4{margin-left:1rem}.ml-auto{margin-left:auto}.mt-0\\.5{margin-top:.125rem}.mt-1{margin-top:.25rem}.mt-1\\.5{margin-top:.375rem}.mt-2{margin-top:.5rem}.mt-3{margin-top:.75rem}.mt-4{margin-top:1rem}.mt-5{margin-top:1.25rem}.line-clamp-2{overflow:hidden;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2}.block{display:block}.inline{display:inline}.flex{display:flex}.grid{display:grid}.hidden{display:none}.aspect-\\[210\\/297\\]{aspect-ratio:210/297}.h-0\\.5{height:.125rem}.h-1\\.5{height:.375rem}.h-11{height:2.75rem}.h-14{height:3.5rem}.h-16{height:4rem}.h-20{height:5rem}.h-7{height:1.75rem}.h-full{height:100%}.max-h-56{max-height:14rem}.max-h-64{max-height:16rem}.max-h-\\[70vh\\]{max-height:70vh}.min-h-\\[220px\\]{min-height:220px}.min-h-\\[260px\\]{min-height:260px}.min-h-\\[70vh\\]{min-height:70vh}.min-h-\\[90px\\]{min-height:90px}.min-h-screen{min-height:100vh}.w-1\\.5{width:.375rem}.w-1\\/3{width:33.333333%}.w-11{width:2.75rem}.w-14{width:3.5rem}.w-16{width:4rem}.w-20{width:5rem}.w-7{width:1.75rem}.w-full{width:100%}.min-w-0{min-width:0px}.max-w-2xl{max-width:42rem}.max-w-3xl{max-width:48rem}.max-w-4xl{max-width:56rem}.max-w-6xl{max-width:72rem}.max-w-\\[1600px\\]{max-width:1600px}.max-w-\\[1800px\\]{max-width:1800px}.max-w-\\[650px\\]{max-width:650px}.max-w-\\[900px\\]{max-width:900px}.max-w-md{max-width:28rem}.max-w-sm{max-width:24rem}.max-w-xl{max-width:36rem}.flex-1{flex:1 1 0%}.shrink-0{flex-shrink:0}.transform{transform:translate(var(--tw-translate-x),var(--tw-translate-y)) rotate(var(--tw-rotate)) skew(var(--tw-skew-x)) skewY(var(--tw-skew-y)) scaleX(var(--tw-scale-x)) scaleY(var(--tw-scale-y))}.animate-\\[loading_1\\.2s_ease-in-out_infinite\\]{animation:loading 1.2s ease-in-out infinite}@keyframes spin{to{transform:rotate(360deg)}}.animate-spin{animation:spin 1s linear infinite}.cursor-pointer{cursor:pointer}.resize-none{resize:none}.list-inside{list-style-position:inside}.list-disc{list-style-type:disc}.grid-cols-3{grid-template-columns:repeat(3,minmax(0,1fr))}.flex-col{flex-direction:column}.flex-col-reverse{flex-direction:column-reverse}.flex-wrap{flex-wrap:wrap}.items-start{align-items:flex-start}.items-center{align-items:center}.justify-end{justify-content:flex-end}.justify-center{justify-content:center}.justify-between{justify-content:space-between}.gap-1{gap:.25rem}.gap-1\\.5{gap:.375rem}.gap-2{gap:.5rem}.gap-2\\.5{gap:.625rem}.gap-3{gap:.75rem}.gap-4{gap:1rem}.gap-6{gap:1.5rem}.gap-8{gap:2rem}.space-y-1>:not([hidden])~:not([hidden]){--tw-space-y-reverse: 0;margin-top:calc(.25rem * calc(1 - var(--tw-space-y-reverse)));margin-bottom:calc(.25rem * var(--tw-space-y-reverse))}.space-y-2>:not([hidden])~:not([hidden]){--tw-space-y-reverse: 0;margin-top:calc(.5rem * calc(1 - var(--tw-space-y-reverse)));margin-bottom:calc(.5rem * var(--tw-space-y-reverse))}.space-y-3>:not([hidden])~:not([hidden]){--tw-space-y-reverse: 0;margin-top:calc(.75rem * calc(1 - var(--tw-space-y-reverse)));margin-bottom:calc(.75rem * var(--tw-space-y-reverse))}.space-y-4>:not([hidden])~:not([hidden]){--tw-space-y-reverse: 0;margin-top:calc(1rem * calc(1 - var(--tw-space-y-reverse)));margin-bottom:calc(1rem * var(--tw-space-y-reverse))}.space-y-5>:not([hidden])~:not([hidden]){--tw-space-y-reverse: 0;margin-top:calc(1.25rem * calc(1 - var(--tw-space-y-reverse)));margin-bottom:calc(1.25rem * var(--tw-space-y-reverse))}.space-y-6>:not([hidden])~:not([hidden]){--tw-space-y-reverse: 0;margin-top:calc(1.5rem * calc(1 - var(--tw-space-y-reverse)));margin-bottom:calc(1.5rem * var(--tw-space-y-reverse))}.divide-y>:not([hidden])~:not([hidden]){--tw-divide-y-reverse: 0;border-top-width:calc(1px * calc(1 - var(--tw-divide-y-reverse)));border-bottom-width:calc(1px * var(--tw-divide-y-reverse))}.divide-slate-100>:not([hidden])~:not([hidden]){--tw-divide-opacity: 1;border-color:rgb(241 245 249 / var(--tw-divide-opacity, 1))}.self-end{align-self:flex-end}.overflow-hidden{overflow:hidden}.overflow-y-auto{overflow-y:auto}.truncate{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.whitespace-pre-wrap{white-space:pre-wrap}.rounded{border-radius:.25rem}.rounded-2xl{border-radius:1rem}.rounded-full{border-radius:9999px}.rounded-lg{border-radius:.5rem}.rounded-md{border-radius:.375rem}.rounded-xl{border-radius:.75rem}.border{border-width:1px}.border-2{border-width:2px}.border-4{border-width:4px}.border-b{border-bottom-width:1px}.border-dashed{border-style:dashed}.border-amber-200{--tw-border-opacity: 1;border-color:rgb(253 230 138 / var(--tw-border-opacity, 1))}.border-brand-100{--tw-border-opacity: 1;border-color:rgb(231 245 236 / var(--tw-border-opacity, 1))}.border-brand-200{--tw-border-opacity: 1;border-color:rgb(198 233 212 / var(--tw-border-opacity, 1))}.border-brand-400{--tw-border-opacity: 1;border-color:rgb(79 192 138 / var(--tw-border-opacity, 1))}.border-brand-500{--tw-border-opacity: 1;border-color:rgb(36 180 115 / var(--tw-border-opacity, 1))}.border-current{border-color:currentColor}.border-emerald-200{--tw-border-opacity: 1;border-color:rgb(167 243 208 / var(--tw-border-opacity, 1))}.border-red-200{--tw-border-opacity: 1;border-color:rgb(254 202 202 / var(--tw-border-opacity, 1))}.border-slate-200{--tw-border-opacity: 1;border-color:rgb(226 232 240 / var(--tw-border-opacity, 1))}.border-slate-300{--tw-border-opacity: 1;border-color:rgb(203 213 225 / var(--tw-border-opacity, 1))}.border-transparent{border-color:transparent}.bg-accent-50{--tw-bg-opacity: 1;background-color:rgb(253 243 225 / var(--tw-bg-opacity, 1))}.bg-amber-50{--tw-bg-opacity: 1;background-color:rgb(255 251 235 / var(--tw-bg-opacity, 1))}.bg-brand-100{--tw-bg-opacity: 1;background-color:rgb(231 245 236 / var(--tw-bg-opacity, 1))}.bg-brand-50{--tw-bg-opacity: 1;background-color:rgb(239 250 243 / var(--tw-bg-opacity, 1))}.bg-brand-50\\/60{background-color:#effaf399}.bg-brand-600{--tw-bg-opacity: 1;background-color:rgb(23 146 92 / var(--tw-bg-opacity, 1))}.bg-emerald-100{--tw-bg-opacity: 1;background-color:rgb(209 250 229 / var(--tw-bg-opacity, 1))}.bg-emerald-50{--tw-bg-opacity: 1;background-color:rgb(236 253 245 / var(--tw-bg-opacity, 1))}.bg-red-100{--tw-bg-opacity: 1;background-color:rgb(254 226 226 / var(--tw-bg-opacity, 1))}.bg-red-50{--tw-bg-opacity: 1;background-color:rgb(254 242 242 / var(--tw-bg-opacity, 1))}.bg-slate-100{--tw-bg-opacity: 1;background-color:rgb(241 245 249 / var(--tw-bg-opacity, 1))}.bg-slate-300{--tw-bg-opacity: 1;background-color:rgb(203 213 225 / var(--tw-bg-opacity, 1))}.bg-slate-50{--tw-bg-opacity: 1;background-color:rgb(248 250 252 / var(--tw-bg-opacity, 1))}.bg-slate-900\\/40{background-color:#0f172a66}.bg-teal-50{--tw-bg-opacity: 1;background-color:rgb(239 252 249 / var(--tw-bg-opacity, 1))}.bg-white{--tw-bg-opacity: 1;background-color:rgb(255 255 255 / var(--tw-bg-opacity, 1))}.bg-white\\/60{background-color:#fff9}.bg-white\\/70{background-color:#ffffffb3}.bg-white\\/80{background-color:#fffc}.bg-gradient-to-r{background-image:linear-gradient(to right,var(--tw-gradient-stops))}.from-brand-400{--tw-gradient-from: #4fc08a var(--tw-gradient-from-position);--tw-gradient-to: rgb(79 192 138 / 0) var(--tw-gradient-to-position);--tw-gradient-stops: var(--tw-gradient-from), var(--tw-gradient-to)}.to-brand-600{--tw-gradient-to: #17925c var(--tw-gradient-to-position)}.p-1{padding:.25rem}.p-1\\.5{padding:.375rem}.p-10{padding:2.5rem}.p-2{padding:.5rem}.p-3{padding:.75rem}.p-4{padding:1rem}.p-5{padding:1.25rem}.p-6{padding:1.5rem}.p-8{padding:2rem}.px-2{padding-left:.5rem;padding-right:.5rem}.px-2\\.5{padding-left:.625rem;padding-right:.625rem}.px-3{padding-left:.75rem;padding-right:.75rem}.px-4{padding-left:1rem;padding-right:1rem}.px-6{padding-left:1.5rem;padding-right:1.5rem}.py-1{padding-top:.25rem;padding-bottom:.25rem}.py-1\\.5{padding-top:.375rem;padding-bottom:.375rem}.py-2{padding-top:.5rem;padding-bottom:.5rem}.py-20{padding-top:5rem;padding-bottom:5rem}.py-24{padding-top:6rem;padding-bottom:6rem}.py-3{padding-top:.75rem;padding-bottom:.75rem}.py-4{padding-top:1rem;padding-bottom:1rem}.py-6{padding-top:1.5rem;padding-bottom:1.5rem}.pb-10{padding-bottom:2.5rem}.pb-16{padding-bottom:4rem}.pb-2{padding-bottom:.5rem}.pb-20{padding-bottom:5rem}.pl-1{padding-left:.25rem}.pr-1{padding-right:.25rem}.pr-6{padding-right:1.5rem}.pt-2{padding-top:.5rem}.pt-4{padding-top:1rem}.pt-8{padding-top:2rem}.text-left{text-align:left}.text-center{text-align:center}.font-mono{font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,Liberation Mono,Courier New,monospace}.text-2xl{font-size:1.5rem;line-height:2rem}.text-3xl{font-size:1.875rem;line-height:2.25rem}.text-\\[10px\\]{font-size:10px}.text-\\[11px\\]{font-size:11px}.text-base{font-size:1rem;line-height:1.5rem}.text-lg{font-size:1.125rem;line-height:1.75rem}.text-sm{font-size:.875rem;line-height:1.25rem}.text-xl{font-size:1.25rem;line-height:1.75rem}.text-xs{font-size:.75rem;line-height:1rem}.font-bold{font-weight:700}.font-medium{font-weight:500}.font-semibold{font-weight:600}.uppercase{text-transform:uppercase}.capitalize{text-transform:capitalize}.italic{font-style:italic}.leading-relaxed{line-height:1.625}.leading-snug{line-height:1.375}.leading-tight{line-height:1.25}.tracking-wide{letter-spacing:.025em}.text-accent-600{--tw-text-opacity: 1;color:rgb(217 135 6 / var(--tw-text-opacity, 1))}.text-amber-600{--tw-text-opacity: 1;color:rgb(217 119 6 / var(--tw-text-opacity, 1))}.text-amber-700{--tw-text-opacity: 1;color:rgb(180 83 9 / var(--tw-text-opacity, 1))}.text-brand-400{--tw-text-opacity: 1;color:rgb(79 192 138 / var(--tw-text-opacity, 1))}.text-brand-500{--tw-text-opacity: 1;color:rgb(36 180 115 / var(--tw-text-opacity, 1))}.text-brand-600{--tw-text-opacity: 1;color:rgb(23 146 92 / var(--tw-text-opacity, 1))}.text-brand-700{--tw-text-opacity: 1;color:rgb(15 122 73 / var(--tw-text-opacity, 1))}.text-brand-700\\/80{color:#0f7a49cc}.text-brand-800{--tw-text-opacity: 1;color:rgb(12 95 58 / var(--tw-text-opacity, 1))}.text-emerald-500{--tw-text-opacity: 1;color:rgb(16 185 129 / var(--tw-text-opacity, 1))}.text-emerald-600{--tw-text-opacity: 1;color:rgb(5 150 105 / var(--tw-text-opacity, 1))}.text-emerald-700{--tw-text-opacity: 1;color:rgb(4 120 87 / var(--tw-text-opacity, 1))}.text-emerald-800{--tw-text-opacity: 1;color:rgb(6 95 70 / var(--tw-text-opacity, 1))}.text-red-500{--tw-text-opacity: 1;color:rgb(239 68 68 / var(--tw-text-opacity, 1))}.text-red-600{--tw-text-opacity: 1;color:rgb(220 38 38 / var(--tw-text-opacity, 1))}.text-red-700{--tw-text-opacity: 1;color:rgb(185 28 28 / var(--tw-text-opacity, 1))}.text-red-800{--tw-text-opacity: 1;color:rgb(153 27 27 / var(--tw-text-opacity, 1))}.text-slate-300{--tw-text-opacity: 1;color:rgb(203 213 225 / var(--tw-text-opacity, 1))}.text-slate-400{--tw-text-opacity: 1;color:rgb(148 163 184 / var(--tw-text-opacity, 1))}.text-slate-50{--tw-text-opacity: 1;color:rgb(248 250 252 / var(--tw-text-opacity, 1))}.text-slate-500{--tw-text-opacity: 1;color:rgb(100 116 139 / var(--tw-text-opacity, 1))}.text-slate-600{--tw-text-opacity: 1;color:rgb(71 85 105 / var(--tw-text-opacity, 1))}.text-slate-700{--tw-text-opacity: 1;color:rgb(51 65 85 / var(--tw-text-opacity, 1))}.text-slate-800{--tw-text-opacity: 1;color:rgb(30 41 59 / var(--tw-text-opacity, 1))}.text-slate-900{--tw-text-opacity: 1;color:rgb(15 23 42 / var(--tw-text-opacity, 1))}.text-teal-600{--tw-text-opacity: 1;color:rgb(27 133 116 / var(--tw-text-opacity, 1))}.text-white{--tw-text-opacity: 1;color:rgb(255 255 255 / var(--tw-text-opacity, 1))}.line-through{text-decoration-line:line-through}.decoration-red-400{text-decoration-color:#f87171}.opacity-0{opacity:0}.shadow{--tw-shadow: 0 1px 3px 0 rgb(0 0 0 / .1), 0 1px 2px -1px rgb(0 0 0 / .1);--tw-shadow-colored: 0 1px 3px 0 var(--tw-shadow-color), 0 1px 2px -1px var(--tw-shadow-color);box-shadow:var(--tw-ring-offset-shadow, 0 0 #0000),var(--tw-ring-shadow, 0 0 #0000),var(--tw-shadow)}.shadow-sm{--tw-shadow: 0 1px 2px 0 rgb(0 0 0 / .05);--tw-shadow-colored: 0 1px 2px 0 var(--tw-shadow-color);box-shadow:var(--tw-ring-offset-shadow, 0 0 #0000),var(--tw-ring-shadow, 0 0 #0000),var(--tw-shadow)}.shadow-brand-200{--tw-shadow-color: #c6e9d4;--tw-shadow: var(--tw-shadow-colored)}.ring-1{--tw-ring-offset-shadow: var(--tw-ring-inset) 0 0 0 var(--tw-ring-offset-width) var(--tw-ring-offset-color);--tw-ring-shadow: var(--tw-ring-inset) 0 0 0 calc(1px + var(--tw-ring-offset-width)) var(--tw-ring-color);box-shadow:var(--tw-ring-offset-shadow),var(--tw-ring-shadow),var(--tw-shadow, 0 0 #0000)}.ring-brand-200{--tw-ring-opacity: 1;--tw-ring-color: rgb(198 233 212 / var(--tw-ring-opacity, 1))}.ring-brand-300{--tw-ring-opacity: 1;--tw-ring-color: rgb(152 216 181 / var(--tw-ring-opacity, 1))}.filter{filter:var(--tw-blur) var(--tw-brightness) var(--tw-contrast) var(--tw-grayscale) var(--tw-hue-rotate) var(--tw-invert) var(--tw-saturate) var(--tw-sepia) var(--tw-drop-shadow)}.backdrop-blur{--tw-backdrop-blur: blur(8px);-webkit-backdrop-filter:var(--tw-backdrop-blur) var(--tw-backdrop-brightness) var(--tw-backdrop-contrast) var(--tw-backdrop-grayscale) var(--tw-backdrop-hue-rotate) var(--tw-backdrop-invert) var(--tw-backdrop-opacity) var(--tw-backdrop-saturate) var(--tw-backdrop-sepia);backdrop-filter:var(--tw-backdrop-blur) var(--tw-backdrop-brightness) var(--tw-backdrop-contrast) var(--tw-backdrop-grayscale) var(--tw-backdrop-hue-rotate) var(--tw-backdrop-invert) var(--tw-backdrop-opacity) var(--tw-backdrop-saturate) var(--tw-backdrop-sepia)}.backdrop-blur-sm{--tw-backdrop-blur: blur(4px);-webkit-backdrop-filter:var(--tw-backdrop-blur) var(--tw-backdrop-brightness) var(--tw-backdrop-contrast) var(--tw-backdrop-grayscale) var(--tw-backdrop-hue-rotate) var(--tw-backdrop-invert) var(--tw-backdrop-opacity) var(--tw-backdrop-saturate) var(--tw-backdrop-sepia);backdrop-filter:var(--tw-backdrop-blur) var(--tw-backdrop-brightness) var(--tw-backdrop-contrast) var(--tw-backdrop-grayscale) var(--tw-backdrop-hue-rotate) var(--tw-backdrop-invert) var(--tw-backdrop-opacity) var(--tw-backdrop-saturate) var(--tw-backdrop-sepia)}.transition-all{transition-property:all;transition-timing-function:cubic-bezier(.4,0,.2,1);transition-duration:.15s}.transition-colors{transition-property:color,background-color,border-color,text-decoration-color,fill,stroke;transition-timing-function:cubic-bezier(.4,0,.2,1);transition-duration:.15s}.transition-opacity{transition-property:opacity;transition-timing-function:cubic-bezier(.4,0,.2,1);transition-duration:.15s}.transition-shadow{transition-property:box-shadow;transition-timing-function:cubic-bezier(.4,0,.2,1);transition-duration:.15s}.duration-700{transition-duration:.7s}.page-backdrop{position:absolute;top:0;right:0;bottom:0;left:0;z-index:0;overflow:hidden;pointer-events:none;background-image:radial-gradient(circle,rgba(23,146,92,.14) 1px,transparent 1px);background-size:24px 24px;background-position:-8px -8px}.page-backdrop:before,.page-backdrop:after{content:"";position:absolute;border-radius:9999px;filter:blur(90px);opacity:.35}.page-backdrop:before{top:-12rem;right:-8rem;width:32rem;height:32rem;background:radial-gradient(circle,#24b473,transparent 70%)}.page-backdrop:after{bottom:-14rem;left:-10rem;width:28rem;height:28rem;background:radial-gradient(circle,#f2751f,transparent 70%);opacity:.18}.first\\:pt-0:first-child{padding-top:0}.last\\:pb-0:last-child{padding-bottom:0}.hover\\:border-brand-200:hover{--tw-border-opacity: 1;border-color:rgb(198 233 212 / var(--tw-border-opacity, 1))}.hover\\:border-slate-300:hover{--tw-border-opacity: 1;border-color:rgb(203 213 225 / var(--tw-border-opacity, 1))}.hover\\:bg-brand-50:hover{--tw-bg-opacity: 1;background-color:rgb(239 250 243 / var(--tw-bg-opacity, 1))}.hover\\:bg-red-50:hover{--tw-bg-opacity: 1;background-color:rgb(254 242 242 / var(--tw-bg-opacity, 1))}.hover\\:bg-slate-100:hover{--tw-bg-opacity: 1;background-color:rgb(241 245 249 / var(--tw-bg-opacity, 1))}.hover\\:bg-slate-50:hover{--tw-bg-opacity: 1;background-color:rgb(248 250 252 / var(--tw-bg-opacity, 1))}.hover\\:text-red-500:hover{--tw-text-opacity: 1;color:rgb(239 68 68 / var(--tw-text-opacity, 1))}.hover\\:text-red-700:hover{--tw-text-opacity: 1;color:rgb(185 28 28 / var(--tw-text-opacity, 1))}.hover\\:text-slate-600:hover{--tw-text-opacity: 1;color:rgb(71 85 105 / var(--tw-text-opacity, 1))}.hover\\:underline:hover{text-decoration-line:underline}.hover\\:shadow-md:hover{--tw-shadow: 0 4px 6px -1px rgb(0 0 0 / .1), 0 2px 4px -2px rgb(0 0 0 / .1);--tw-shadow-colored: 0 4px 6px -1px var(--tw-shadow-color), 0 2px 4px -2px var(--tw-shadow-color);box-shadow:var(--tw-ring-offset-shadow, 0 0 #0000),var(--tw-ring-shadow, 0 0 #0000),var(--tw-shadow)}.group:hover .group-hover\\:block{display:block}.group:hover .group-hover\\:bg-brand-50{--tw-bg-opacity: 1;background-color:rgb(239 250 243 / var(--tw-bg-opacity, 1))}.group:hover .group-hover\\:text-brand-500{--tw-text-opacity: 1;color:rgb(36 180 115 / var(--tw-text-opacity, 1))}.group:hover .group-hover\\:opacity-100{opacity:1}@media (min-width: 640px){.sm\\:absolute{position:absolute}.sm\\:right-4{right:1rem}.sm\\:top-5{top:1.25rem}.sm\\:grid-cols-2{grid-template-columns:repeat(2,minmax(0,1fr))}.sm\\:grid-cols-3{grid-template-columns:repeat(3,minmax(0,1fr))}.sm\\:flex-row{flex-direction:row}.sm\\:justify-center{justify-content:center}.sm\\:gap-3{gap:.75rem}.sm\\:px-4{padding-left:1rem;padding-right:1rem}.sm\\:text-4xl{font-size:2.25rem;line-height:2.5rem}}@media (min-width: 1024px){.lg\\:grid-cols-2{grid-template-columns:repeat(2,minmax(0,1fr))}.lg\\:grid-cols-3{grid-template-columns:repeat(3,minmax(0,1fr))}.lg\\:grid-cols-\\[1\\.4fr_1fr\\]{grid-template-columns:1.4fr 1fr}.lg\\:items-start{align-items:flex-start}.lg\\:gap-3{gap:.75rem}}@media (min-width: 1280px){.xl\\:grid-cols-4{grid-template-columns:repeat(4,minmax(0,1fr))}}';
function Z0({
  onRoute: e,
  registerNavigate: t
}) {
  const { pathname: n } = zn(), r = sh(), l = Nr();
  return k.useEffect(() => (t((i) => l(i)), () => t(null)), [l, t]), k.useEffect(() => {
    e == null || e(n, r === "REPLACE");
  }, [n]), null;
}
function tg(e, t) {
  e0({ baseUrl: t.apiBase, getToken: t.getToken }), t0({ onHome: t.onHome });
  const n = e.shadowRoot ?? e.attachShadow({ mode: "open" });
  n.replaceChildren();
  const r = document.createElement("style");
  r.textContent = q0;
  const l = document.createElement("div");
  n.append(r, l);
  let i = null;
  const o = (s) => {
    i = s;
  }, u = bd(l);
  return u.render(
    /* @__PURE__ */ a.jsx(k.StrictMode, { children: /* @__PURE__ */ a.jsxs(Nh, { initialEntries: [t.initialPath || "/"], children: [
      /* @__PURE__ */ a.jsx(Z0, { onRoute: t.onRoute, registerNavigate: o }),
      /* @__PURE__ */ a.jsx(G0, {})
    ] }) })
  ), {
    unmount() {
      u.unmount(), n.replaceChildren();
    },
    navigate(s) {
      i == null || i(s);
    }
  };
}
export {
  tg as mountResumeBuilder
};
