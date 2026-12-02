# url-ast benchmark report

> Generated: Wed, 02 Dec 2026 18:32:32 GMT with `bun run benchmark` on Bun 1.4.0, linux x64

The following benchmarks compare **url-ast** against other URL / query-string parsing libraries.
Each section only includes libraries that implement the tested operation themselves.
Every library is measured through its public API. url-ast pays for the JS/WASM boundary on each call.

> Lower latency is better. Higher throughput is better.

### Parse (Simple)

Full URL parsing / constructor cost on a simple URL. Participants: url-ast, url-ast@3.0.1 (ts), native-url, url-parse, qs, fast-querystring, query-string.

| Task Name | Latency avg (ns) | Throughput avg (ops/s) |
| :--- | :--- | :--- |
| **native-url** | **117.15** | **10,095,717** |
| fast-querystring | 351.50 | 3,296,511 |
| query-string | 1701.80 | 700,293 |
| qs | 2328.30 | 526,989 |
| url-ast | 2219.12 | 498,326 |
| url-ast@3.0.1 (ts) | 2630.27 | 413,436 |
| url-parse | 3046.84 | 374,679 |


### Parse (Complex)

Full URL parsing / constructor cost on a complex URL. Participants: url-ast, url-ast@3.0.1 (ts), native-url, url-parse, qs, fast-querystring, query-string.

| Task Name | Latency avg (ns) | Throughput avg (ops/s) |
| :--- | :--- | :--- |
| **native-url** | **131.02** | **8,803,146** |
| fast-querystring | 381.18 | 3,054,884 |
| query-string | 1860.40 | 630,566 |
| qs | 2221.38 | 540,932 |
| url-parse | 3609.89 | 335,040 |
| url-ast | 3620.00 | 315,634 |
| url-ast@3.0.1 (ts) | 4612.81 | 240,748 |


### Params (Template)

Route parameter extraction from a template URL (e.g. /users/:id.number). Participants: url-ast, url-ast@3.0.1 (ts).

| Task Name | Latency avg (ns) | Throughput avg (ops/s) |
| :--- | :--- | :--- |
| **url-ast** | **2256.58** | **464,134** |
| url-ast@3.0.1 (ts) | 3265.33 | 354,139 |


### Query (Simple)

Query-string extraction on a simple URL. Participants: url-ast, url-ast@3.0.1 (ts), native-url, url-parse, qs, fast-querystring, query-string.

| Task Name | Latency avg (ns) | Throughput avg (ops/s) |
| :--- | :--- | :--- |
| **fast-querystring** | **305.35** | **3,656,455** |
| native-url | 614.64 | 1,975,074 |
| query-string | 1578.50 | 730,595 |
| qs | 1893.13 | 610,181 |
| url-ast | 2154.34 | 508,812 |
| url-parse | 3104.62 | 370,308 |
| url-ast@3.0.1 (ts) | 3272.85 | 340,334 |


### Query (Complex)

Query-string extraction on a complex URL. Participants: url-ast, url-ast@3.0.1 (ts), native-url, url-parse, qs, fast-querystring, query-string.

| Task Name | Latency avg (ns) | Throughput avg (ops/s) |
| :--- | :--- | :--- |
| **fast-querystring** | **322.85** | **3,509,618** |
| native-url | 636.69 | 1,904,741 |
| query-string | 1735.94 | 668,861 |
| qs | 2062.47 | 568,611 |
| url-ast | 2176.96 | 504,184 |
| url-parse | 3306.17 | 355,603 |
| url-ast@3.0.1 (ts) | 4682.42 | 237,293 |


### Query (Bare)

Query-string extraction on a bare query string. Participants: url-ast, url-ast@3.0.1 (ts), native-url, url-parse, qs, fast-querystring, query-string.

| Task Name | Latency avg (ns) | Throughput avg (ops/s) |
| :--- | :--- | :--- |
| **fast-querystring** | **463.25** | **2,469,222** |
| native-url | 984.25 | 1,181,426 |
| query-string | 2949.71 | 380,236 |
| qs | 3256.87 | 347,522 |
| url-ast | 3372.65 | 314,409 |
| url-parse | 4151.09 | 278,653 |
| url-ast@3.0.1 (ts) | 4434.95 | 246,546 |


### Fragment (Simple)

Fragment / hash extraction on a simple URL. Participants: url-ast, url-ast@3.0.1 (ts), native-url, url-parse, query-string.

| Task Name | Latency avg (ns) | Throughput avg (ops/s) |
| :--- | :--- | :--- |
| **native-url** | **165.34** | **7,370,933** |
| query-string | 336.44 | 3,739,304 |
| url-ast | 444.95 | 2,462,004 |
| url-parse | 1381.77 | 826,115 |
| url-ast@3.0.1 (ts) | 1912.73 | 590,650 |


### Fragment (Complex)

Fragment / hash extraction on a complex URL. Participants: url-ast, url-ast@3.0.1 (ts), native-url, url-parse, query-string.

| Task Name | Latency avg (ns) | Throughput avg (ops/s) |
| :--- | :--- | :--- |
| **native-url** | **176.44** | **7,038,742** |
| url-ast | 520.08 | 2,152,691 |
| url-parse | 1499.73 | 796,079 |
| query-string | 1850.21 | 641,897 |
| url-ast@3.0.1 (ts) | 4319.81 | 254,058 |


### Hostname (Simple)

Hostname extraction on a simple URL. Participants: url-ast, url-ast@3.0.1 (ts), native-url, url-parse.

| Task Name | Latency avg (ns) | Throughput avg (ops/s) |
| :--- | :--- | :--- |
| **native-url** | **163.09** | **7,217,245** |
| url-ast | 561.89 | 1,893,322 |
| url-parse | 1388.13 | 818,304 |
| url-ast@3.0.1 (ts) | 2802.54 | 391,429 |


### Hostname (Complex)

Hostname extraction on a complex URL. Participants: url-ast, url-ast@3.0.1 (ts), native-url, url-parse.

| Task Name | Latency avg (ns) | Throughput avg (ops/s) |
| :--- | :--- | :--- |
| **native-url** | **174.98** | **6,841,062** |
| url-ast | 600.06 | 1,771,684 |
| url-parse | 1454.43 | 777,481 |
| url-ast@3.0.1 (ts) | 4284.93 | 252,335 |


### Port

Port extraction from a URL with an explicit port. Participants: url-ast, url-ast@3.0.1 (ts), native-url, url-parse.

| Task Name | Latency avg (ns) | Throughput avg (ops/s) |
| :--- | :--- | :--- |
| **native-url** | **185.24** | **6,304,437** |
| url-ast | 600.31 | 1,780,740 |
| url-parse | 1411.12 | 799,743 |
| url-ast@3.0.1 (ts) | 4259.94 | 254,383 |


### Protocol (HTTP)

Protocol extraction from an HTTP URL. Participants: url-ast, url-ast@3.0.1 (ts), native-url, url-parse.

| Task Name | Latency avg (ns) | Throughput avg (ops/s) |
| :--- | :--- | :--- |
| **native-url** | **205.48** | **6,248,213** |
| url-ast | 615.05 | 1,808,398 |
| url-parse | 1537.69 | 787,701 |
| url-ast@3.0.1 (ts) | 2844.21 | 395,395 |


### Protocol (HTTPS)

Protocol extraction from an HTTPS URL. Participants: url-ast, url-ast@3.0.1 (ts), native-url, url-parse.

| Task Name | Latency avg (ns) | Throughput avg (ops/s) |
| :--- | :--- | :--- |
| **native-url** | **185.07** | **6,335,413** |
| url-ast | 654.89 | 1,726,595 |
| url-parse | 1517.18 | 751,153 |
| url-ast@3.0.1 (ts) | 4728.30 | 239,467 |


### Pathname (Simple)

Pathname extraction on a simple URL. Participants: url-ast, url-ast@3.0.1 (ts), native-url, url-parse.

| Task Name | Latency avg (ns) | Throughput avg (ops/s) |
| :--- | :--- | :--- |
| **native-url** | **173.47** | **6,803,359** |
| url-ast | 633.14 | 1,745,170 |
| url-parse | 1419.46 | 811,254 |
| url-ast@3.0.1 (ts) | 2936.65 | 375,771 |


### Pathname (Complex)

Pathname extraction on a complex URL. Participants: url-ast, url-ast@3.0.1 (ts), native-url, url-parse.

| Task Name | Latency avg (ns) | Throughput avg (ops/s) |
| :--- | :--- | :--- |
| **native-url** | **165.87** | **7,046,496** |
| url-ast | 623.59 | 1,720,468 |
| url-parse | 1469.85 | 777,686 |
| url-ast@3.0.1 (ts) | 4588.47 | 239,921 |

