/* Kinokino for Lampa TV — compact ES5 build. Source: src/kinopoisk.plugin.js */
;
/**
 * Copyright (c) 2014-present, Facebook, Inc.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

var runtime = (function (exports) {
  "use strict";

  var Op = Object.prototype;
  var hasOwn = Op.hasOwnProperty;
  var defineProperty = Object.defineProperty || function (obj, key, desc) { obj[key] = desc.value; };
  var undefined; // More compressible than void 0.
  var $Symbol = typeof Symbol === "function" ? Symbol : {};
  var iteratorSymbol = $Symbol.iterator || "@@iterator";
  var asyncIteratorSymbol = $Symbol.asyncIterator || "@@asyncIterator";
  var toStringTagSymbol = $Symbol.toStringTag || "@@toStringTag";

  function define(obj, key, value) {
    Object.defineProperty(obj, key, {
      value: value,
      enumerable: true,
      configurable: true,
      writable: true
    });
    return obj[key];
  }
  try {
    // IE 8 has a broken Object.defineProperty that only works on DOM objects.
    define({}, "");
  } catch (err) {
    define = function(obj, key, value) {
      return obj[key] = value;
    };
  }

  function wrap(innerFn, outerFn, self, tryLocsList) {
    // If outerFn provided and outerFn.prototype is a Generator, then outerFn.prototype instanceof Generator.
    var protoGenerator = outerFn && outerFn.prototype instanceof Generator ? outerFn : Generator;
    var generator = Object.create(protoGenerator.prototype);
    var context = new Context(tryLocsList || []);

    // The ._invoke method unifies the implementations of the .next,
    // .throw, and .return methods.
    defineProperty(generator, "_invoke", { value: makeInvokeMethod(innerFn, self, context) });

    return generator;
  }
  exports.wrap = wrap;

  // Try/catch helper to minimize deoptimizations. Returns a completion
  // record like context.tryEntries[i].completion. This interface could
  // have been (and was previously) designed to take a closure to be
  // invoked without arguments, but in all the cases we care about we
  // already have an existing method we want to call, so there's no need
  // to create a new function object. We can even get away with assuming
  // the method takes exactly one argument, since that happens to be true
  // in every case, so we don't have to touch the arguments object. The
  // only additional allocation required is the completion record, which
  // has a stable shape and so hopefully should be cheap to allocate.
  function tryCatch(fn, obj, arg) {
    try {
      return { type: "normal", arg: fn.call(obj, arg) };
    } catch (err) {
      return { type: "throw", arg: err };
    }
  }

  var GenStateSuspendedStart = "suspendedStart";
  var GenStateSuspendedYield = "suspendedYield";
  var GenStateExecuting = "executing";
  var GenStateCompleted = "completed";

  // Returning this object from the innerFn has the same effect as
  // breaking out of the dispatch switch statement.
  var ContinueSentinel = {};

  // Dummy constructor functions that we use as the .constructor and
  // .constructor.prototype properties for functions that return Generator
  // objects. For full spec compliance, you may wish to configure your
  // minifier not to mangle the names of these two functions.
  function Generator() {}
  function GeneratorFunction() {}
  function GeneratorFunctionPrototype() {}

  // This is a polyfill for %IteratorPrototype% for environments that
  // don't natively support it.
  var IteratorPrototype = {};
  define(IteratorPrototype, iteratorSymbol, function () {
    return this;
  });

  var getProto = Object.getPrototypeOf;
  var NativeIteratorPrototype = getProto && getProto(getProto(values([])));
  if (NativeIteratorPrototype &&
      NativeIteratorPrototype !== Op &&
      hasOwn.call(NativeIteratorPrototype, iteratorSymbol)) {
    // This environment has a native %IteratorPrototype%; use it instead
    // of the polyfill.
    IteratorPrototype = NativeIteratorPrototype;
  }

  var Gp = GeneratorFunctionPrototype.prototype =
    Generator.prototype = Object.create(IteratorPrototype);
  GeneratorFunction.prototype = GeneratorFunctionPrototype;
  defineProperty(Gp, "constructor", { value: GeneratorFunctionPrototype, configurable: true });
  defineProperty(
    GeneratorFunctionPrototype,
    "constructor",
    { value: GeneratorFunction, configurable: true }
  );
  GeneratorFunction.displayName = define(
    GeneratorFunctionPrototype,
    toStringTagSymbol,
    "GeneratorFunction"
  );

  // Helper for defining the .next, .throw, and .return methods of the
  // Iterator interface in terms of a single ._invoke method.
  function defineIteratorMethods(prototype) {
    ["next", "throw", "return"].forEach(function(method) {
      define(prototype, method, function(arg) {
        return this._invoke(method, arg);
      });
    });
  }

  exports.isGeneratorFunction = function(genFun) {
    var ctor = typeof genFun === "function" && genFun.constructor;
    return ctor
      ? ctor === GeneratorFunction ||
        // For the native GeneratorFunction constructor, the best we can
        // do is to check its .name property.
        (ctor.displayName || ctor.name) === "GeneratorFunction"
      : false;
  };

  exports.mark = function(genFun) {
    if (Object.setPrototypeOf) {
      Object.setPrototypeOf(genFun, GeneratorFunctionPrototype);
    } else {
      genFun.__proto__ = GeneratorFunctionPrototype;
      define(genFun, toStringTagSymbol, "GeneratorFunction");
    }
    genFun.prototype = Object.create(Gp);
    return genFun;
  };

  // Within the body of any async function, `await x` is transformed to
  // `yield regeneratorRuntime.awrap(x)`, so that the runtime can test
  // `hasOwn.call(value, "__await")` to determine if the yielded value is
  // meant to be awaited.
  exports.awrap = function(arg) {
    return { __await: arg };
  };

  function AsyncIterator(generator, PromiseImpl) {
    function invoke(method, arg, resolve, reject) {
      var record = tryCatch(generator[method], generator, arg);
      if (record.type === "throw") {
        reject(record.arg);
      } else {
        var result = record.arg;
        var value = result.value;
        if (value &&
            typeof value === "object" &&
            hasOwn.call(value, "__await")) {
          return PromiseImpl.resolve(value.__await).then(function(value) {
            invoke("next", value, resolve, reject);
          }, function(err) {
            invoke("throw", err, resolve, reject);
          });
        }

        return PromiseImpl.resolve(value).then(function(unwrapped) {
          // When a yielded Promise is resolved, its final value becomes
          // the .value of the Promise<{value,done}> result for the
          // current iteration.
          result.value = unwrapped;
          resolve(result);
        }, function(error) {
          // If a rejected Promise was yielded, throw the rejection back
          // into the async generator function so it can be handled there.
          return invoke("throw", error, resolve, reject);
        });
      }
    }

    var previousPromise;

    function enqueue(method, arg) {
      function callInvokeWithMethodAndArg() {
        return new PromiseImpl(function(resolve, reject) {
          invoke(method, arg, resolve, reject);
        });
      }

      return previousPromise =
        // If enqueue has been called before, then we want to wait until
        // all previous Promises have been resolved before calling invoke,
        // so that results are always delivered in the correct order. If
        // enqueue has not been called before, then it is important to
        // call invoke immediately, without waiting on a callback to fire,
        // so that the async generator function has the opportunity to do
        // any necessary setup in a predictable way. This predictability
        // is why the Promise constructor synchronously invokes its
        // executor callback, and why async functions synchronously
        // execute code before the first await. Since we implement simple
        // async functions in terms of async generators, it is especially
        // important to get this right, even though it requires care.
        previousPromise ? previousPromise.then(
          callInvokeWithMethodAndArg,
          // Avoid propagating failures to Promises returned by later
          // invocations of the iterator.
          callInvokeWithMethodAndArg
        ) : callInvokeWithMethodAndArg();
    }

    // Define the unified helper method that is used to implement .next,
    // .throw, and .return (see defineIteratorMethods).
    defineProperty(this, "_invoke", { value: enqueue });
  }

  defineIteratorMethods(AsyncIterator.prototype);
  define(AsyncIterator.prototype, asyncIteratorSymbol, function () {
    return this;
  });
  exports.AsyncIterator = AsyncIterator;

  // Note that simple async functions are implemented on top of
  // AsyncIterator objects; they just return a Promise for the value of
  // the final result produced by the iterator.
  exports.async = function(innerFn, outerFn, self, tryLocsList, PromiseImpl) {
    if (PromiseImpl === void 0) PromiseImpl = Promise;

    var iter = new AsyncIterator(
      wrap(innerFn, outerFn, self, tryLocsList),
      PromiseImpl
    );

    return exports.isGeneratorFunction(outerFn)
      ? iter // If outerFn is a generator, return the full iterator.
      : iter.next().then(function(result) {
          return result.done ? result.value : iter.next();
        });
  };

  function makeInvokeMethod(innerFn, self, context) {
    var state = GenStateSuspendedStart;

    return function invoke(method, arg) {
      if (state === GenStateExecuting) {
        throw new Error("Generator is already running");
      }

      if (state === GenStateCompleted) {
        if (method === "throw") {
          throw arg;
        }

        // Be forgiving, per GeneratorResume behavior specified since ES2015:
        // ES2015 spec, step 3: https://262.ecma-international.org/6.0/#sec-generatorresume
        // Latest spec, step 2: https://tc39.es/ecma262/#sec-generatorresume
        return doneResult();
      }

      context.method = method;
      context.arg = arg;

      while (true) {
        var delegate = context.delegate;
        if (delegate) {
          var delegateResult = maybeInvokeDelegate(delegate, context);
          if (delegateResult) {
            if (delegateResult === ContinueSentinel) continue;
            return delegateResult;
          }
        }

        if (context.method === "next") {
          // Setting context._sent for legacy support of Babel's
          // function.sent implementation.
          context.sent = context._sent = context.arg;

        } else if (context.method === "throw") {
          if (state === GenStateSuspendedStart) {
            state = GenStateCompleted;
            throw context.arg;
          }

          context.dispatchException(context.arg);

        } else if (context.method === "return") {
          context.abrupt("return", context.arg);
        }

        state = GenStateExecuting;

        var record = tryCatch(innerFn, self, context);
        if (record.type === "normal") {
          // If an exception is thrown from innerFn, we leave state ===
          // GenStateExecuting and loop back for another invocation.
          state = context.done
            ? GenStateCompleted
            : GenStateSuspendedYield;

          if (record.arg === ContinueSentinel) {
            continue;
          }

          return {
            value: record.arg,
            done: context.done
          };

        } else if (record.type === "throw") {
          state = GenStateCompleted;
          // Dispatch the exception by looping back around to the
          // context.dispatchException(context.arg) call above.
          context.method = "throw";
          context.arg = record.arg;
        }
      }
    };
  }

  // Call delegate.iterator[context.method](context.arg) and handle the
  // result, either by returning a { value, done } result from the
  // delegate iterator, or by modifying context.method and context.arg,
  // setting context.delegate to null, and returning the ContinueSentinel.
  function maybeInvokeDelegate(delegate, context) {
    var methodName = context.method;
    var method = delegate.iterator[methodName];
    if (method === undefined) {
      // A .throw or .return when the delegate iterator has no .throw
      // method, or a missing .next method, always terminate the
      // yield* loop.
      context.delegate = null;

      // Note: ["return"] must be used for ES3 parsing compatibility.
      if (methodName === "throw" && delegate.iterator["return"]) {
        // If the delegate iterator has a return method, give it a
        // chance to clean up.
        context.method = "return";
        context.arg = undefined;
        maybeInvokeDelegate(delegate, context);

        if (context.method === "throw") {
          // If maybeInvokeDelegate(context) changed context.method from
          // "return" to "throw", let that override the TypeError below.
          return ContinueSentinel;
        }
      }
      if (methodName !== "return") {
        context.method = "throw";
        context.arg = new TypeError(
          "The iterator does not provide a '" + methodName + "' method");
      }

      return ContinueSentinel;
    }

    var record = tryCatch(method, delegate.iterator, context.arg);

    if (record.type === "throw") {
      context.method = "throw";
      context.arg = record.arg;
      context.delegate = null;
      return ContinueSentinel;
    }

    var info = record.arg;

    if (! info) {
      context.method = "throw";
      context.arg = new TypeError("iterator result is not an object");
      context.delegate = null;
      return ContinueSentinel;
    }

    if (info.done) {
      // Assign the result of the finished delegate to the temporary
      // variable specified by delegate.resultName (see delegateYield).
      context[delegate.resultName] = info.value;

      // Resume execution at the desired location (see delegateYield).
      context.next = delegate.nextLoc;

      // If context.method was "throw" but the delegate handled the
      // exception, let the outer generator proceed normally. If
      // context.method was "next", forget context.arg since it has been
      // "consumed" by the delegate iterator. If context.method was
      // "return", allow the original .return call to continue in the
      // outer generator.
      if (context.method !== "return") {
        context.method = "next";
        context.arg = undefined;
      }

    } else {
      // Re-yield the result returned by the delegate method.
      return info;
    }

    // The delegate iterator is finished, so forget it and continue with
    // the outer generator.
    context.delegate = null;
    return ContinueSentinel;
  }

  // Define Generator.prototype.{next,throw,return} in terms of the
  // unified ._invoke helper method.
  defineIteratorMethods(Gp);

  define(Gp, toStringTagSymbol, "Generator");

  // A Generator should always return itself as the iterator object when the
  // @@iterator function is called on it. Some browsers' implementations of the
  // iterator prototype chain incorrectly implement this, causing the Generator
  // object to not be returned from this call. This ensures that doesn't happen.
  // See https://github.com/facebook/regenerator/issues/274 for more details.
  define(Gp, iteratorSymbol, function() {
    return this;
  });

  define(Gp, "toString", function() {
    return "[object Generator]";
  });

  function pushTryEntry(locs) {
    var entry = { tryLoc: locs[0] };

    if (1 in locs) {
      entry.catchLoc = locs[1];
    }

    if (2 in locs) {
      entry.finallyLoc = locs[2];
      entry.afterLoc = locs[3];
    }

    this.tryEntries.push(entry);
  }

  function resetTryEntry(entry) {
    var record = entry.completion || {};
    record.type = "normal";
    delete record.arg;
    entry.completion = record;
  }

  function Context(tryLocsList) {
    // The root entry object (effectively a try statement without a catch
    // or a finally block) gives us a place to store values thrown from
    // locations where there is no enclosing try statement.
    this.tryEntries = [{ tryLoc: "root" }];
    tryLocsList.forEach(pushTryEntry, this);
    this.reset(true);
  }

  exports.keys = function(val) {
    var object = Object(val);
    var keys = [];
    for (var key in object) {
      keys.push(key);
    }
    keys.reverse();

    // Rather than returning an object with a next method, we keep
    // things simple and return the next function itself.
    return function next() {
      while (keys.length) {
        var key = keys.pop();
        if (key in object) {
          next.value = key;
          next.done = false;
          return next;
        }
      }

      // To avoid creating an additional object, we just hang the .value
      // and .done properties off the next function object itself. This
      // also ensures that the minifier will not anonymize the function.
      next.done = true;
      return next;
    };
  };

  function values(iterable) {
    if (iterable != null) {
      var iteratorMethod = iterable[iteratorSymbol];
      if (iteratorMethod) {
        return iteratorMethod.call(iterable);
      }

      if (typeof iterable.next === "function") {
        return iterable;
      }

      if (!isNaN(iterable.length)) {
        var i = -1, next = function next() {
          while (++i < iterable.length) {
            if (hasOwn.call(iterable, i)) {
              next.value = iterable[i];
              next.done = false;
              return next;
            }
          }

          next.value = undefined;
          next.done = true;

          return next;
        };

        return next.next = next;
      }
    }

    throw new TypeError(typeof iterable + " is not iterable");
  }
  exports.values = values;

  function doneResult() {
    return { value: undefined, done: true };
  }

  Context.prototype = {
    constructor: Context,

    reset: function(skipTempReset) {
      this.prev = 0;
      this.next = 0;
      // Resetting context._sent for legacy support of Babel's
      // function.sent implementation.
      this.sent = this._sent = undefined;
      this.done = false;
      this.delegate = null;

      this.method = "next";
      this.arg = undefined;

      this.tryEntries.forEach(resetTryEntry);

      if (!skipTempReset) {
        for (var name in this) {
          // Not sure about the optimal order of these conditions:
          if (name.charAt(0) === "t" &&
              hasOwn.call(this, name) &&
              !isNaN(+name.slice(1))) {
            this[name] = undefined;
          }
        }
      }
    },

    stop: function() {
      this.done = true;

      var rootEntry = this.tryEntries[0];
      var rootRecord = rootEntry.completion;
      if (rootRecord.type === "throw") {
        throw rootRecord.arg;
      }

      return this.rval;
    },

    dispatchException: function(exception) {
      if (this.done) {
        throw exception;
      }

      var context = this;
      function handle(loc, caught) {
        record.type = "throw";
        record.arg = exception;
        context.next = loc;

        if (caught) {
          // If the dispatched exception was caught by a catch block,
          // then let that catch block handle the exception normally.
          context.method = "next";
          context.arg = undefined;
        }

        return !! caught;
      }

      for (var i = this.tryEntries.length - 1; i >= 0; --i) {
        var entry = this.tryEntries[i];
        var record = entry.completion;

        if (entry.tryLoc === "root") {
          // Exception thrown outside of any try block that could handle
          // it, so set the completion value of the entire function to
          // throw the exception.
          return handle("end");
        }

        if (entry.tryLoc <= this.prev) {
          var hasCatch = hasOwn.call(entry, "catchLoc");
          var hasFinally = hasOwn.call(entry, "finallyLoc");

          if (hasCatch && hasFinally) {
            if (this.prev < entry.catchLoc) {
              return handle(entry.catchLoc, true);
            } else if (this.prev < entry.finallyLoc) {
              return handle(entry.finallyLoc);
            }

          } else if (hasCatch) {
            if (this.prev < entry.catchLoc) {
              return handle(entry.catchLoc, true);
            }

          } else if (hasFinally) {
            if (this.prev < entry.finallyLoc) {
              return handle(entry.finallyLoc);
            }

          } else {
            throw new Error("try statement without catch or finally");
          }
        }
      }
    },

    abrupt: function(type, arg) {
      for (var i = this.tryEntries.length - 1; i >= 0; --i) {
        var entry = this.tryEntries[i];
        if (entry.tryLoc <= this.prev &&
            hasOwn.call(entry, "finallyLoc") &&
            this.prev < entry.finallyLoc) {
          var finallyEntry = entry;
          break;
        }
      }

      if (finallyEntry &&
          (type === "break" ||
           type === "continue") &&
          finallyEntry.tryLoc <= arg &&
          arg <= finallyEntry.finallyLoc) {
        // Ignore the finally entry if control is not jumping to a
        // location outside the try/catch block.
        finallyEntry = null;
      }

      var record = finallyEntry ? finallyEntry.completion : {};
      record.type = type;
      record.arg = arg;

      if (finallyEntry) {
        this.method = "next";
        this.next = finallyEntry.finallyLoc;
        return ContinueSentinel;
      }

      return this.complete(record);
    },

    complete: function(record, afterLoc) {
      if (record.type === "throw") {
        throw record.arg;
      }

      if (record.type === "break" ||
          record.type === "continue") {
        this.next = record.arg;
      } else if (record.type === "return") {
        this.rval = this.arg = record.arg;
        this.method = "return";
        this.next = "end";
      } else if (record.type === "normal" && afterLoc) {
        this.next = afterLoc;
      }

      return ContinueSentinel;
    },

    finish: function(finallyLoc) {
      for (var i = this.tryEntries.length - 1; i >= 0; --i) {
        var entry = this.tryEntries[i];
        if (entry.finallyLoc === finallyLoc) {
          this.complete(entry.completion, entry.afterLoc);
          resetTryEntry(entry);
          return ContinueSentinel;
        }
      }
    },

    "catch": function(tryLoc) {
      for (var i = this.tryEntries.length - 1; i >= 0; --i) {
        var entry = this.tryEntries[i];
        if (entry.tryLoc === tryLoc) {
          var record = entry.completion;
          if (record.type === "throw") {
            var thrown = record.arg;
            resetTryEntry(entry);
          }
          return thrown;
        }
      }

      // The context.catch method must only be called with a location
      // argument that corresponds to a known catch block.
      throw new Error("illegal catch attempt");
    },

    delegateYield: function(iterable, resultName, nextLoc) {
      this.delegate = {
        iterator: values(iterable),
        resultName: resultName,
        nextLoc: nextLoc
      };

      if (this.method === "next") {
        // Deliberately forget the last sent value so that we don't
        // accidentally pass it on to the delegate.
        this.arg = undefined;
      }

      return ContinueSentinel;
    }
  };

  // Regardless of whether this script is executing as a CommonJS module
  // or not, return the runtime object so that we can declare the variable
  // regeneratorRuntime in the outer scope, which allows this module to be
  // injected easily by `bin/regenerator --include-runtime script.js`.
  return exports;

}(
  // If this script is executing as a CommonJS module, use module.exports
  // as the regeneratorRuntime namespace. Otherwise create a new empty
  // object. Either way, the resulting object will be used to initialize
  // the regeneratorRuntime variable at the top of this file.
  typeof module === "object" ? module.exports : {}
));

try {
  regeneratorRuntime = runtime;
} catch (accidentalStrictMode) {
  // This module should not be running in strict mode, so the above
  // assignment should always work unless something is misconfigured. Just
  // in case runtime.js accidentally runs in strict mode, in modern engines
  // we can explicitly access globalThis. In older engines we can escape
  // strict mode using a global Function call. This could conceivably fail
  // if a Content Security Policy forbids using Function, but in that case
  // the proper solution is to fix the accidental strict mode problem. If
  // you've misconfigured your bundler to force strict mode and applied a
  // CSP to forbid Function, and you're not willing to fix either of those
  // problems, please detail your unique predicament in a GitHub issue.
  if (typeof globalThis === "object") {
    globalThis.regeneratorRuntime = runtime;
  } else {
    Function("r", "regeneratorRuntime = r")(runtime);
  }
}

;
function _regenerator() { var e, t, r = "function" == typeof Symbol ? Symbol : {}, n = r.iterator || "@@iterator", o = r.toStringTag || "@@toStringTag"; function i(r, n, o, i) { var c = n && n.prototype instanceof Generator ? n : Generator, u = Object.create(c.prototype); return _regeneratorDefine2(u, "_invoke", function (r, n, o) { var i, c, u, f = 0, p = o || [], y = !1, G = { p: 0, n: 0, v: e, a: d, f: d.bind(e, 4), d: function d(t, r) { return i = t, c = 0, u = e, G.n = r, a; } }; function d(r, n) { for (c = r, u = n, t = 0; !y && f && !o && t < p.length; t++) { var o, i = p[t], d = G.p, l = i[2]; r > 3 ? (o = l === n) && (u = i[(c = i[4]) ? 5 : (c = 3, 3)], i[4] = i[5] = e) : i[0] <= d && ((o = r < 2 && d < i[1]) ? (c = 0, G.v = n, G.n = i[1]) : d < l && (o = r < 3 || i[0] > n || n > l) && (i[4] = r, i[5] = n, G.n = l, c = 0)); } if (o || r > 1) return a; throw y = !0, n; } return function (o, p, l) { if (f > 1) throw TypeError("Generator is already running"); for (y && 1 === p && d(p, l), c = p, u = l; (t = c < 2 ? e : u) || !y;) { i || (c ? (c > 1 && (G.n = c < 3 ? -1 : u), d(c, u)) : G.v = u); try { if (f = 2, i) { if (c || (o = "next"), t = i[o]) { if (!(t = t.call(i, u))) throw TypeError("iterator result is not an object"); if (!t.done) return t; u = t.value, c < 2 && (c = 0); } else 1 === c && (t = i.return) && t.call(i), c < 2 && (u = TypeError("The iterator does not provide a '" + o + "' method"), c = 1); i = e; } else if ((t = (y = G.n < 0) ? u : r.call(n, G)) !== a) break; } catch (t) { i = e, c = 1, u = t; } finally { f = 1; } } return { value: t, done: y }; }; }(r, o, i), !0), u; } var a = {}; function Generator() {} function GeneratorFunction() {} function GeneratorFunctionPrototype() {} t = Object.getPrototypeOf; var c = [][n] ? t(t([][n]())) : (_regeneratorDefine2(t = {}, n, function () { return this; }), t), u = GeneratorFunctionPrototype.prototype = Generator.prototype = Object.create(c); function f(e) { return Object.setPrototypeOf ? Object.setPrototypeOf(e, GeneratorFunctionPrototype) : (e.__proto__ = GeneratorFunctionPrototype, _regeneratorDefine2(e, o, "GeneratorFunction")), e.prototype = Object.create(u), e; } return GeneratorFunction.prototype = GeneratorFunctionPrototype, _regeneratorDefine2(u, "constructor", GeneratorFunctionPrototype), _regeneratorDefine2(GeneratorFunctionPrototype, "constructor", GeneratorFunction), GeneratorFunction.displayName = "GeneratorFunction", _regeneratorDefine2(GeneratorFunctionPrototype, o, "GeneratorFunction"), _regeneratorDefine2(u), _regeneratorDefine2(u, o, "Generator"), _regeneratorDefine2(u, n, function () { return this; }), _regeneratorDefine2(u, "toString", function () { return "[object Generator]"; }), (_regenerator = function _regenerator() { return { w: i, m: f }; })(); }
function _regeneratorDefine2(e, r, n, t) { var i = Object.defineProperty; try { i({}, "", {}); } catch (e) { i = 0; } _regeneratorDefine2 = function _regeneratorDefine(e, r, n, t) { function o(r, n) { _regeneratorDefine2(e, r, function (e) { return this._invoke(r, n, e); }); } r ? i ? i(e, r, { value: n, enumerable: !t, configurable: !t, writable: !t }) : e[r] = n : (o("next", 0), o("throw", 1), o("return", 2)); }, _regeneratorDefine2(e, r, n, t); }
function _toConsumableArray(r) { var a = _iterableToArray(r); return a === r ? _arrayLikeToArray(r) : a || _unsupportedIterableToArray(r) || _nonIterableSpread(); }
function _nonIterableSpread() { throw new TypeError("Invalid attempt to spread non-iterable instance.\nIn order to be iterable, non-array objects must have a [Symbol.iterator]() method."); }
function _iterableToArray(r) { var e = "undefined" != typeof Symbol && r[Symbol.iterator] || r["@@iterator"]; if (Array.isArray(r) && (null == e || e === ("undefined" != typeof Symbol && [][Symbol.iterator]) || e === []["@@iterator"])) return r; if (null != e) { for (var t, o = [], a = e.call(r); !(t = a.next()).done;) o.push(t.value); return o; } }
function asyncGeneratorStep(n, t, e, r, o, a, c) { try { var i = n[a](c), u = i.value; } catch (n) { return void e(n); } i.done ? t(u) : Promise.resolve(u).then(r, o); }
function _asyncToGenerator(n) { return function () { var t = this, e = arguments; return new Promise(function (r, o) { var a = n.apply(t, e); function _next(n) { asyncGeneratorStep(a, r, o, _next, _throw, "next", n); } function _throw(n) { asyncGeneratorStep(a, r, o, _next, _throw, "throw", n); } _next(void 0); }); }; }
function _createForOfIteratorHelper(r, t) { var e = "undefined" != typeof Symbol && r[Symbol.iterator] || r["@@iterator"]; if (!e) { if (Array.isArray(r) || (e = _unsupportedIterableToArray(r)) || t && r && "number" == typeof r.length) { e && (r = e); var _n = 0, F = function F() {}; return { s: F, n: function n() { return _n >= r.length ? { done: !0 } : { done: !1, value: r[_n++] }; }, e: function e(r) { throw r; }, f: F }; } throw new TypeError("Invalid attempt to iterate non-iterable instance.\nIn order to be iterable, non-array objects must have a [Symbol.iterator]() method."); } var o, a = !0, i = !1; return { s: function s() { e = e.call(r); }, n: function n() { var r = e.next(); return a = r.done, r; }, e: function e(r) { i = !0, o = r; }, f: function f() { try { if (!a) { var r = e.return; if (null != r && (r = r.call(e), Object(r) !== r)) throw TypeError("iterator result is not an object"); } } finally { if (i) throw o; } } }; }
function _unsupportedIterableToArray(r, a) { if (r) { if ("string" == typeof r) return _arrayLikeToArray(r, a); var t = {}.toString.call(r).slice(8, -1); return "Object" === t && r.constructor && (t = r.constructor.name), "Map" === t || "Set" === t ? Array.from(r) : "Arguments" === t || /^(?:Ui|I)nt(?:8|16|32)(?:Clamped)?Array$/.test(t) ? _arrayLikeToArray(r, a) : void 0; } }
function _arrayLikeToArray(r, a) { (null == a || a > r.length) && (a = r.length); for (var e = 0, n = Array(a); e < a; e++) n[e] = r[e]; return n; }
function _typeof(o) { "@babel/helpers - typeof"; return _typeof = "function" == typeof Symbol && "symbol" == typeof Symbol.iterator ? function (o) { return typeof o; } : function (o) { return o && "function" == typeof Symbol && o.constructor === Symbol && o !== Symbol.prototype ? "symbol" : typeof o; }, _typeof(o); }
(function kinokinoForLampaPlugin() {
  'use strict';

  var SEARCH_ENDPOINT = 'https://kinopoiskapiunofficial.tech/api/v2.1/films/search-by-keyword';
  var SEARCH_KEY = '2d55adfd-019d-4567-bbf7-67d503f61b5a';
  var SOURCE_ENDPOINT = 'https://api.delivembd.ws/embed/kp/';
  var PLUGIN_FLAG = '__kinokinoTvPluginStarted';
  function text(value) {
    return String(value == null ? '' : value).replace(/\s+/g, ' ').trim();
  }
  function validKinopoiskId(value) {
    var result = text(value);
    return /^\d{3,12}$/.test(result) ? result : '';
  }
  function normalizeTitle(value) {
    return text(value).toLowerCase().replace(/\u0451/g, "\u0435").replace(/[^a-z0-9\u0430-\u044f]+/gi, ' ').trim();
  }
  function movieYear(movie) {
    var raw = text(movie && movie.year, movie && movie.release_year, movie && movie.release_date, movie && movie.first_air_date, movie && movie.premiere_date);
    var match = raw.match(/\b(18\d{2}|19\d{2}|20\d{2})\b/);
    return match ? Number(match[1]) : 0;
  }
  function explicitKinopoiskId(movie) {
    if (!movie || _typeof(movie) !== 'object') return '';
    var direct = [movie.kinopoisk_id, movie.kp_id, movie.kinopoiskId, movie.kinopoiskID, movie.external_ids && movie.external_ids.kinopoisk, movie.externalIds && movie.externalIds.kinopoisk, movie.ids && movie.ids.kinopoisk].map(validKinopoiskId).find(Boolean);
    if (direct) return direct;
    if (/^(kinopoisk|kp)$/i.test(text(movie.source))) return validKinopoiskId(movie.id);
    return '';
  }
  function titleScore(candidate, movie) {
    var wanted = [movie.title, movie.name, movie.original_title, movie.original_name].map(normalizeTitle).filter(Boolean);
    var actual = [candidate.nameRu, candidate.nameEn, candidate.nameOriginal, candidate.title, candidate.name].map(normalizeTitle).filter(Boolean);
    var best = 0;
    var _iterator = _createForOfIteratorHelper(wanted),
      _step;
    try {
      for (_iterator.s(); !(_step = _iterator.n()).done;) {
        var left = _step.value;
        var _iterator2 = _createForOfIteratorHelper(actual),
          _step2;
        try {
          var _loop = function _loop() {
            var right = _step2.value;
            if (left === right) best = Math.max(best, 100);else if (left.includes(right) || right.includes(left)) best = Math.max(best, 70);else {
              var leftWords = left.split(' ');
              var rightWords = right.split(' ');
              var rightSet = new Set(rightWords);
              var shared = leftWords.filter(function (word) {
                return rightSet.has(word);
              }).length;
              best = Math.max(best, shared / Math.max(leftWords.length, rightWords.length, 1) * 55);
            }
          };
          for (_iterator2.s(); !(_step2 = _iterator2.n()).done;) {
            _loop();
          }
        } catch (err) {
          _iterator2.e(err);
        } finally {
          _iterator2.f();
        }
      }
    } catch (err) {
      _iterator.e(err);
    } finally {
      _iterator.f();
    }
    return best;
  }
  function chooseKinopoiskMatch(films, movie) {
    if (!Array.isArray(films) || !films.length) return null;
    var year = movieYear(movie);
    var best = null;
    var bestScore = -Infinity;
    var _iterator3 = _createForOfIteratorHelper(films),
      _step3;
    try {
      var _loop2 = function _loop2() {
        var candidate = _step3.value;
        var wantedTitles = [movie.title, movie.name, movie.original_title, movie.original_name].map(normalizeTitle);
        var exact = [candidate.nameRu, candidate.nameEn, candidate.nameOriginal].map(normalizeTitle).some(function (item) {
          return wantedTitles.includes(item);
        });
        var candidateYear = Number(candidate.year || candidate.start_year || 0);
        var yearDistance = year && candidateYear ? Math.abs(year - candidateYear) : 4;
        if (year && candidateYear && yearDistance > 2 && !exact) return 1;
        var score = titleScore(candidate, movie) - yearDistance * 12;
        if (score > bestScore) {
          best = candidate;
          bestScore = score;
        }
      };
      for (_iterator3.s(); !(_step3 = _iterator3.n()).done;) {
        if (_loop2()) continue;
      }
    } catch (err) {
      _iterator3.e(err);
    } finally {
      _iterator3.f();
    }
    return best && bestScore >= 28 ? best : null;
  }
  function pluginError(code, message) {
    var error = new Error(message);
    error.code = code;
    return error;
  }
  function requestText(url, headers) {
    return new Promise(function (resolve, reject) {
      if (typeof fetch === 'function') {
        fetch(url, {
          headers: headers,
          cache: 'no-store'
        }).then(function (response) {
          return response.text().then(function (body) {
            resolve({
              status: response.status,
              ok: response.ok,
              body: body
            });
          });
        }).catch(reject);
        return;
      }
      var request = new XMLHttpRequest();
      request.open('GET', url, true);
      request.timeout = 20000;
      Object.keys(headers || {}).forEach(function (name) {
        return request.setRequestHeader(name, headers[name]);
      });
      request.onload = function () {
        return resolve({
          status: request.status,
          ok: request.status >= 200 && request.status < 300,
          body: request.responseText
        });
      };
      request.onerror = function () {
        return reject(new Error('Network error'));
      };
      request.ontimeout = function () {
        return reject(new Error('Network timeout'));
      };
      request.send();
    });
  }
  function resolveKinopoiskId(_x, _x2) {
    return _resolveKinopoiskId.apply(this, arguments);
  }
  function _resolveKinopoiskId() {
    _resolveKinopoiskId = _asyncToGenerator(_regenerator().m(function _callee(movie, manualId) {
      var explicit, titles, year, queries, _i2, _queries, query, response, json, match, id, _t;
      return _regenerator().w(function (_context) {
        while (1) switch (_context.p = _context.n) {
          case 0:
            explicit = validKinopoiskId(manualId) || explicitKinopoiskId(movie);
            if (!explicit) {
              _context.n = 1;
              break;
            }
            return _context.a(2, explicit);
          case 1:
            titles = _toConsumableArray(new Set([text(movie.title), text(movie.name), text(movie.original_title), text(movie.original_name)].filter(Boolean))).slice(0, 3);
            if (titles.length) {
              _context.n = 2;
              break;
            }
            throw pluginError('KP_NOT_FOUND', 'В карточке нет названия для поиска на Кинопоиске.');
          case 2:
            year = movieYear(movie);
            queries = [];
            titles.forEach(function (title) {
              if (year && !queries.includes("".concat(title, " ").concat(year))) queries.push("".concat(title, " ").concat(year));
              if (!queries.includes(title)) queries.push(title);
            });
            queries.splice(4);
            _i2 = 0, _queries = queries;
          case 3:
            if (!(_i2 < _queries.length)) {
              _context.n = 11;
              break;
            }
            query = _queries[_i2];
            response = void 0;
            _context.p = 4;
            _context.n = 5;
            return requestText("".concat(SEARCH_ENDPOINT, "?keyword=").concat(encodeURIComponent(query)), {
              'X-API-KEY': SEARCH_KEY
            });
          case 5:
            response = _context.v;
            _context.n = 7;
            break;
          case 6:
            _context.p = 6;
            _t = _context.v;
            throw pluginError('KP_NOT_FOUND', 'Поиск Кинопоиска недоступен на этом устройстве.');
          case 7:
            if (![401, 403, 429].includes(response.status)) {
              _context.n = 8;
              break;
            }
            throw pluginError('KP_NOT_FOUND', 'Поиск Кинопоиска временно ограничен.');
          case 8:
            if (response.ok) {
              _context.n = 9;
              break;
            }
            return _context.a(3, 10);
          case 9:
            json = JSON.parse(response.body);
            match = chooseKinopoiskMatch(json.films || [], movie);
            id = match && validKinopoiskId(match.filmId || match.kinopoiskId || match.kp_id || match.id);
            if (!id) {
              _context.n = 10;
              break;
            }
            return _context.a(2, id);
          case 10:
            _i2++;
            _context.n = 3;
            break;
          case 11:
            throw pluginError('KP_NOT_FOUND', 'Фильм не найден на Кинопоиске.');
          case 12:
            return _context.a(2);
        }
      }, _callee, null, [[4, 6]]);
    }));
    return _resolveKinopoiskId.apply(this, arguments);
  }
  function parseObjectLiteral(source) {
    var input = String(source || '');
    var index = 0;
    function fail(message) {
      throw new Error("".concat(message, " at position ").concat(index));
    }
    function skip() {
      for (;;) {
        while (index < input.length && /\s/.test(input[index])) index += 1;
        if (input.slice(index, index + 2) === '//') {
          index += 2;
          while (index < input.length && input[index] !== '\n' && input[index] !== '\r') index += 1;
          continue;
        }
        if (input.slice(index, index + 2) === '/*') {
          var end = input.indexOf('*/', index + 2);
          if (end < 0) fail('Unclosed comment');
          index = end + 2;
          continue;
        }
        break;
      }
    }
    function readHex(length) {
      var value = input.slice(index, index + length);
      if (!new RegExp("^[0-9a-fA-F]{".concat(length, "}$")).test(value)) fail('Invalid hexadecimal escape');
      index += length;
      return parseInt(value, 16);
    }
    function readString() {
      var quote = input[index++];
      var result = '';
      while (index < input.length) {
        var char = input[index++];
        if (char === quote) return result;
        if (char !== '\\') {
          if (char.charCodeAt(0) < 32) fail('Control character in string');
          result += char;
          continue;
        }
        if (index >= input.length) fail('Unclosed escape');
        var escaped = input[index++];
        if (escaped === 'n') result += '\n';else if (escaped === 'r') result += '\r';else if (escaped === 't') result += '\t';else if (escaped === 'b') result += '\b';else if (escaped === 'f') result += '\f';else if (escaped === 'v') result += '\v';else if (escaped === '0') result += '\0';else if (escaped === 'x') result += String.fromCharCode(readHex(2));else if (escaped === 'u') {
          if (input[index] === '{') {
            var end = input.indexOf('}', index + 1);
            if (end < 0) fail('Unclosed Unicode escape');
            var hex = input.slice(index + 1, end);
            if (!/^[0-9a-fA-F]{1,6}$/.test(hex)) fail('Invalid Unicode escape');
            var codePoint = parseInt(hex, 16);
            if (codePoint > 0x10ffff) fail('Unicode escape is out of range');
            result += String.fromCodePoint(codePoint);
            index = end + 1;
          } else result += String.fromCharCode(readHex(4));
        } else if (escaped === '\n') {} else if (escaped === '\r') {
          if (input[index] === '\n') index += 1;
        } else result += escaped;
      }
      fail('Unclosed string');
    }
    function readIdentifier() {
      var start = index;
      if (!/[A-Za-z_$]/.test(input[index] || '')) fail('Expected identifier');
      index += 1;
      while (index < input.length && /[A-Za-z0-9_$]/.test(input[index])) index += 1;
      return input.slice(start, index);
    }
    function skipQuoted(quote) {
      index += 1;
      while (index < input.length) {
        var char = input[index++];
        if (char === '\\') {
          index += 1;
          continue;
        }
        if (char === quote) return;
      }
      fail('Unclosed quoted value');
    }
    function skipBalancedBlock(open, close) {
      index += 1;
      var depth = 1;
      while (index < input.length) {
        var char = input[index];
        if (char === '"' || char === "'" || char === '`') {
          skipQuoted(char);
          continue;
        }
        if (input.slice(index, index + 2) === '//') {
          index += 2;
          while (index < input.length && input[index] !== '\n' && input[index] !== '\r') index += 1;
          continue;
        }
        if (input.slice(index, index + 2) === '/*') {
          var end = input.indexOf('*/', index + 2);
          if (end < 0) fail('Unclosed comment');
          index = end + 2;
          continue;
        }
        index += 1;
        if (char === open) depth += 1;else if (char === close) {
          depth -= 1;
          if (depth === 0) return;
        }
      }
      fail('Unclosed function expression');
    }
    function ignoreFunctionExpression() {
      if (input.slice(index, index + 8) !== 'function') fail('Expected function');
      index += 8;
      skip();
      if (input[index] !== '(') fail('Expected function parameters');
      skipBalancedBlock('(', ')');
      skip();
      if (input[index] !== '{') fail('Expected function body');
      skipBalancedBlock('{', '}');
      return null;
    }
    function readArray(depth) {
      index += 1;
      var result = [];
      skip();
      if (input[index] === ']') {
        index += 1;
        return result;
      }
      for (;;) {
        result.push(readValue(depth + 1));
        skip();
        if (input[index] === ']') {
          index += 1;
          return result;
        }
        if (input[index] !== ',') fail('Expected comma in array');
        index += 1;
        skip();
        if (input[index] === ']') {
          index += 1;
          return result;
        }
      }
    }
    function readObject(depth) {
      index += 1;
      var result = {};
      skip();
      if (input[index] === '}') {
        index += 1;
        return result;
      }
      for (;;) {
        skip();
        var quote = input[index];
        var key = quote === '"' || quote === "'" ? readString() : readIdentifier();
        if (key === '__proto__') fail('Unsupported object key');
        skip();
        if (input[index] !== ':') fail('Expected colon after object key');
        index += 1;
        skip();
        if (key === 'tracker' && input.slice(index, index + 8) === 'function') {
          result[key] = ignoreFunctionExpression();
        } else if (key === 'longDownload') {
          var product = input.slice(index).match(/^\d+(?:\.\d+)?(?:\s*\*\s*\d+(?:\.\d+)?)+/);
          if (!product) fail('Unsupported numeric expression');
          result[key] = product[0].split('*').reduce(function (value, part) {
            return value * Number(part.trim());
          }, 1);
          index += product[0].length;
        } else result[key] = readValue(depth + 1);
        skip();
        if (input[index] === '}') {
          index += 1;
          return result;
        }
        if (input[index] !== ',') fail('Expected comma in object');
        index += 1;
        skip();
        if (input[index] === '}') {
          index += 1;
          return result;
        }
      }
    }
    function readValue(depth) {
      if (depth > 80) fail('Object nesting is too deep');
      skip();
      var char = input[index];
      if (char === '{') return readObject(depth);
      if (char === '[') return readArray(depth);
      if (char === '"' || char === "'") return readString();
      for (var _i = 0, _arr = ['true', 'false', 'null']; _i < _arr.length; _i++) {
        var literal = _arr[_i];
        if (input.slice(index, index + literal.length) === literal) {
          index += literal.length;
          if (literal === 'true') return true;
          if (literal === 'false') return false;
          return null;
        }
      }
      var number = input.slice(index).match(/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/);
      if (number) {
        index += number[0].length;
        return Number(number[0]);
      }
      fail('Unsupported value');
    }
    skip();
    if (input[index] !== '{') fail('Expected object');
    var result = readObject(0);
    skip();
    if (index !== input.length) fail('Unexpected data after object');
    return result;
  }
  function extractPlayerData(html) {
    var match = String(html || '').match(/makePlayer\s*\(\s*(\{[\s\S]*?\})\s*\)\s*;/);
    if (!match) throw new Error('Источник не вернул данные плеера.');
    return parseObjectLiteral(match[1]);
  }
  function loadPlayerData(_x3) {
    return _loadPlayerData.apply(this, arguments);
  }
  function _loadPlayerData() {
    _loadPlayerData = _asyncToGenerator(_regenerator().m(function _callee2(kinopoiskId) {
      var response, html, _t2, _t3;
      return _regenerator().w(function (_context2) {
        while (1) switch (_context2.p = _context2.n) {
          case 0:
            _context2.p = 0;
            _context2.n = 1;
            return requestText("".concat(SOURCE_ENDPOINT).concat(encodeURIComponent(kinopoiskId)), {
              Accept: 'text/html'
            });
          case 1:
            response = _context2.v;
            _context2.n = 3;
            break;
          case 2:
            _context2.p = 2;
            _t2 = _context2.v;
            throw pluginError('SOURCE_UNAVAILABLE', 'Источник kinokino сейчас недоступен.');
          case 3:
            if (response.ok) {
              _context2.n = 4;
              break;
            }
            throw pluginError('SOURCE_UNAVAILABLE', "\u0418\u0441\u0442\u043E\u0447\u043D\u0438\u043A \u043E\u0442\u0432\u0435\u0442\u0438\u043B \u043E\u0448\u0438\u0431\u043A\u043E\u0439 ".concat(response.status, "."));
          case 4:
            html = response.body;
            _context2.p = 5;
            return _context2.a(2, extractPlayerData(html));
          case 6:
            _context2.p = 6;
            _t3 = _context2.v;
            throw pluginError('SOURCE_FORMAT', "\u0418\u0441\u0442\u043E\u0447\u043D\u0438\u043A \u0432\u0435\u0440\u043D\u0443\u043B \u043D\u0435\u043E\u0436\u0438\u0434\u0430\u043D\u043D\u044B\u0439 \u0444\u043E\u0440\u043C\u0430\u0442: ".concat(_t3.message));
          case 7:
            return _context2.a(2);
        }
      }, _callee2, null, [[5, 6], [0, 2]]);
    }));
    return _loadPlayerData.apply(this, arguments);
  }
  function subtitlesFrom(items) {
    return (Array.isArray(items) ? items : []).filter(function (item) {
      return item && item.url;
    }).map(function (item, index) {
      return {
        label: text(item.name) || "\u0421\u0443\u0431\u0442\u0438\u0442\u0440\u044B ".concat(index + 1),
        url: item.url
      };
    });
  }
  function qualityFromStreams(source) {
    if (!source) return null;
    var quality = {};
    if (source.dash) quality['1080p'] = source.dash;
    if (source.dasha) quality['1080p AV1'] = source.dasha;
    if (source.hls) quality['720p'] = source.hls;
    return Object.keys(quality).length > 1 ? quality : null;
  }
  function getSeasons(data) {
    var seasons = data && data.playlist && Array.isArray(data.playlist.seasons) ? data.playlist.seasons : [];
    return seasons.filter(function (season) {
      return season && !season.blocked && Array.isArray(season.episodes) && season.episodes.some(function (episode) {
        return episode && episode.hls;
      });
    }).slice().sort(function (left, right) {
      return Number(left.season) - Number(right.season);
    });
  }
  function getEpisodes(season) {
    return (season && Array.isArray(season.episodes) ? season.episodes : []).filter(function (episode) {
      return episode && episode.hls;
    }).slice().sort(function (left, right) {
      return Number(left.episode) - Number(right.episode);
    });
  }
  function makeTimeline(movie, season, episode) {
    if (!window.Lampa || !window.Lampa.Timeline || !window.Lampa.Utils) return null;
    try {
      var name = text(movie.original_title || movie.original_name || movie.title || movie.name || movie.id);
      var hash = window.Lampa.Utils.hash(season != null ? "".concat(season).concat(episode).concat(name) : name);
      return window.Lampa.Timeline.view(hash, window.Lampa.Timeline.link(movie, season, episode));
    } catch (_unused) {
      return null;
    }
  }
  function playMovie(data, movie) {
    if (!data || !data.source || !(data.source.hls || data.source.dash || data.source.dasha)) {
      throw pluginError('NO_STREAM', data && data.blocked ? 'Источник заблокировал этот фильм.' : 'Для фильма не найден HLS-поток.');
    }
    var item = {
      title: text(data.title || movie.title || movie.name) || 'Kinokino',
      url: data.source.hls || data.source.dash || data.source.dasha,
      subtitles: subtitlesFrom(data.source.cc)
    };
    var quality = qualityFromStreams(data.source);
    if (quality) item.quality = quality;
    var timeline = makeTimeline(movie);
    if (timeline) item.timeline = timeline;
    item.continue_play = true;
    window.Lampa.Player.playlist([item]);
    window.Lampa.Player.play(item);
  }
  function playEpisode(seasonData, selected, movie) {
    var episodes = getEpisodes(seasonData);
    if (!episodes.length) throw pluginError('NO_STREAM', 'В выбранном сезоне нет доступных серий.');
    var playlist = episodes.map(function (episode) {
      var item = {
        title: text(episode.title) || "\u0421\u0435\u0440\u0438\u044F ".concat(episode.episode),
        url: episode.hls || episode.dash || episode.dasha,
        subtitles: subtitlesFrom(episode.cc),
        continue_play: true
      };
      var quality = qualityFromStreams(episode);
      if (quality) item.quality = quality;
      var timeline = makeTimeline(movie, seasonData.season, episode.episode);
      if (timeline) item.timeline = timeline;
      return item;
    });
    var selectedIndex = Math.max(0, episodes.findIndex(function (episode) {
      return String(episode.episode) === String(selected.episode) && String(episode.id || '') === String(selected.id || '');
    }));
    var first = playlist[selectedIndex];
    if (playlist.length > 1) first.playlist = playlist;
    window.Lampa.Player.playlist(playlist);
    window.Lampa.Player.play(first);
  }
  function askManualId() {
    return new Promise(function (resolve) {
      var done = function done(value) {
        var id = validKinopoiskId(value);
        if (!id) {
          window.Lampa.Noty.show('ID Кинопоиска должен содержать только цифры.');
          return;
        }
        resolve(id);
      };
      if (window.Lampa.Input && typeof window.Lampa.Input.edit === 'function') {
        window.Lampa.Input.edit({
          title: 'ID фильма или сериала на Кинопоиске',
          value: '',
          free: true,
          nosave: true,
          nomic: true,
          confirmOnly: true
        }, done);
      } else {
        var value = window.prompt('Введите числовой ID Кинопоиска');
        if (value != null) done(value);
      }
    });
  }
  function closeSelectSoon(callback) {
    setTimeout(function () {
      try {
        window.Lampa.Select.close();
      } catch (_unused2) {}
      setTimeout(callback, 40);
    }, 10);
  }
  function chooseSeason(data, movie) {
    var seasons = getSeasons(data);
    if (!seasons.length) throw pluginError('NO_STREAM', data && data.blocked ? 'Источник заблокировал этот сериал.' : 'В источнике нет доступных серий.');
    window.Lampa.Select.show({
      title: 'Kinokino — выберите сезон',
      items: seasons.map(function (season) {
        return {
          title: "\u0421\u0435\u0437\u043E\u043D ".concat(season.season),
          seasonData: season
        };
      }),
      onSelect: function onSelect(item) {
        closeSelectSoon(function () {
          return chooseEpisode(item.seasonData, data, movie);
        });
      }
    });
  }
  function chooseEpisode(seasonData, data, movie) {
    var episodes = getEpisodes(seasonData);
    if (!episodes.length) {
      window.Lampa.Noty.show('В выбранном сезоне нет доступных серий.');
      return;
    }
    window.Lampa.Select.show({
      title: "Kinokino \u2014 \u0441\u0435\u0437\u043E\u043D ".concat(seasonData.season),
      items: episodes.map(function (episode) {
        return {
          title: text(episode.title) || "\u0421\u0435\u0440\u0438\u044F ".concat(episode.episode),
          episode: episode
        };
      }),
      onSelect: function onSelect(item) {
        closeSelectSoon(function () {
          try {
            playEpisode(seasonData, item.episode, movie);
          } catch (error) {
            window.Lampa.Noty.show("Kinokino: ".concat(error.message));
          }
        });
      }
    });
  }
  function openSource(_x4, _x5, _x6) {
    return _openSource.apply(this, arguments);
  }
  function _openSource() {
    _openSource = _asyncToGenerator(_regenerator().m(function _callee3(movie, button, manualId) {
      var kinopoiskId, data, _t4;
      return _regenerator().w(function (_context3) {
        while (1) switch (_context3.p = _context3.n) {
          case 0:
            if (!(button && button.hasClass('kinokino--loading'))) {
              _context3.n = 1;
              break;
            }
            return _context3.a(2);
          case 1:
            if (button) button.addClass('kinokino--loading').find('span').text('Kinokino…');
            window.Lampa.Noty.show('Kinokino: получаю поток…');
            _context3.p = 2;
            _context3.n = 3;
            return resolveKinopoiskId(movie, manualId);
          case 3:
            kinopoiskId = _context3.v;
            _context3.n = 4;
            return loadPlayerData(kinopoiskId);
          case 4:
            data = _context3.v;
            if (data.playlist && getSeasons(data).length) chooseSeason(data, movie);else playMovie(data, movie);
            _context3.n = 6;
            break;
          case 5:
            _context3.p = 5;
            _t4 = _context3.v;
            if (_t4.code === 'KP_NOT_FOUND') {
              window.Lampa.Noty.show("".concat(_t4.message, " \u0412\u0432\u0435\u0434\u0438 ID \u041A\u0438\u043D\u043E\u043F\u043E\u0438\u0441\u043A\u0430 \u0432\u0440\u0443\u0447\u043D\u0443\u044E."));
              askManualId().then(function (id) {
                return openSource(movie, button, id);
              });
            } else window.Lampa.Noty.show("Kinokino: ".concat(_t4.message || 'поток не найден.'));
          case 6:
            _context3.p = 6;
            if (button) button.removeClass('kinokino--loading').find('span').text('Kinokino');
            return _context3.f(6);
          case 7:
            return _context3.a(2);
        }
      }, _callee3, null, [[2, 5, 6, 7]]);
    }));
    return _openSource.apply(this, arguments);
  }
  function addButton(event) {
    if (!event || event.type !== 'complite' || !event.data || !event.data.movie) return;
    var container;
    try {
      container = event.object.activity.render();
    } catch (_unused3) {
      return;
    }
    if (!container || !container.length) return;
    container.find('.view--kinokino').remove();
    var button = $('<div class="full-start__button selector view--kinokino"><svg viewBox="0 0 24 24" width="512" height="512" aria-hidden="true" style="width:1em;height:1em"><path fill="currentColor" d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v13a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 18.5v-13Zm6 2.25v8.5l6-4.25-6-4.25Z"/></svg><span>Kinokino</span></div>');
    var anchor = container.find('.view--torrent').first();
    if (anchor.length) anchor.after(button);else {
      var buttons = container.find('.full-start__buttons').first();
      if (!buttons.length) return;
      buttons.append(button);
    }
    var movie = event.data.movie;
    button.on('hover:enter', function () {
      return openSource(movie, button);
    });
  }
  function boot() {
    if (window[PLUGIN_FLAG]) return;
    window[PLUGIN_FLAG] = true;
    var initialized = false;
    function init() {
      if (initialized || !window.Lampa || !window.Lampa.Listener) return;
      initialized = true;
      window.Lampa.Listener.follow('full', addButton);
    }
    if (window.appready) init();else if (window.Lampa && window.Lampa.Listener) {
      window.Lampa.Listener.follow('app', function (event) {
        if (event.type === 'ready') init();
      });
    }
    if (!initialized && !window.appready) {
      var timer = setInterval(function () {
        init();
        if (initialized) clearInterval(timer);
      }, 400);
    }
  }
  var exported = {
    chooseKinopoiskMatch: chooseKinopoiskMatch,
    explicitKinopoiskId: explicitKinopoiskId,
    extractPlayerData: extractPlayerData,
    getEpisodes: getEpisodes,
    getSeasons: getSeasons,
    parseObjectLiteral: parseObjectLiteral,
    qualityFromStreams: qualityFromStreams,
    subtitlesFrom: subtitlesFrom,
    validKinopoiskId: validKinopoiskId
  };
  if ((typeof module === "undefined" ? "undefined" : _typeof(module)) === 'object' && module.exports) module.exports = exported;else boot();
})();
;
