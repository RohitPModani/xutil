// Certificate, SAML, JWT, TOTP and key-pair pages, checked against values that
// do not come from the code under test: RFC 4226, 6238, 4648 and 7515 vectors,
// the jwt.io token, and fixtures whose expected fields are the output of
// `openssl x509 -noout -text -fingerprint`, `openssl req -noout -text`,
// `ssh-keygen -lf` and ssh-keygen's own key files. The fixtures are test-only
// keys, generated for this script and used nowhere else.
import ts from 'typescript';
import { readFileSync } from 'node:fs';
import { createHash, createHmac, createPrivateKey, createPublicKey } from 'node:crypto';
import { deflateRawSync } from 'node:zlib';

// prettier-ignore
const FX = {
  "certRsa": "-----BEGIN CERTIFICATE-----\nMIIDjDCCAnSgAwIBAgIJAL/RuCkseSXaMA0GCSqGSIb3DQEBCwUAMGIxCzAJBgNV\nBAYTAkdCMRAwDgYDVQQIDAdFbmdsYW5kMQ8wDQYDVQQHDAZMb25kb24xFzAVBgNV\nBAoMDlhVdGlsIFRlc3QgTHRkMRcwFQYDVQQDDA5yc2EueHV0aWwudGVzdDAeFw0y\nNjExMzAxNjIwMDBaFw0yNzExMzAxNjIwMDBaMGIxCzAJBgNVBAYTAkdCMRAwDgYD\nVQQIDAdFbmdsYW5kMQ8wDQYDVQQHDAZMb25kb24xFzAVBgNVBAoMDlhVdGlsIFRl\nc3QgTHRkMRcwFQYDVQQDDA5yc2EueHV0aWwudGVzdDCCASIwDQYJKoZIhvcNAQEB\nBQADggEPADCCAQoCggEBALSe3wUyR6Nl2HmQymxDcAZ6ymFzYXtGz7Ktu9T6KHbf\nx7S6hsxun4cbd37vX1O2+lW578tpnCSXPtUZqanP1kA1byPQN+lhYHvGRfPw+H+4\n8CP9dYfA/X5ErXsarIV/jG3oeV651c7QQdOg/rOBShJG3mK/tCSflK0h7J2fGRWv\nql48VH5cn8kdkFDdLmBaiCilzqIIAllFEOdxDDuPq3Tmv+9sBUMiyvb+peDp8uOy\nWvMl3AQ9MaxPdkK8F+ZuSJrW4FNZqMi3xBw/qcWVhG+pXWwiIhhYLpz4anaZzk+S\n63wkWOQy2BKHzeRCFhIiF2lFLNTYe3xWmNpa8y/zsHkCAwEAAaNFMEMwEgYDVR0T\nAQH/BAgwBgEB/wIBATAOBgNVHQ8BAf8EBAMCAQYwHQYDVR0OBBYEFHDWTB0vVUKv\nxKPv8VYuMW37pcqEMA0GCSqGSIb3DQEBCwUAA4IBAQAhMgg8xSyw1ObBGoOFLr8Z\n8RfWfD85AlsueDlkFC3zZbQ4658moAkIsROE1mtR9YQvw6zLaLtxCmK1LZ7ZYPFD\ncSdixHO8liiWVUjDmKCsIaUzwGYgTBvHFhGIud9DX0ePCm9mGHX70l7e660150TD\nfWHyQxdsHP5sFpUHX0CFMNxv3sE45AUaCi8Z2Ujaig5NMKP3m/UOFZ4EJJmHsY+/\nfv2EWnZCxnFMcTQDcVp1VdWRIeHdWeBxtn6j33a3Xc3+W5nk7y1ogJcxNqVaa6Rt\n3o0p8sPszUmFH6mxeWqdleRI42xrtxzQJwYnixdzixJu9X3pG2U5rfEV4LK7VZmR\n-----END CERTIFICATE-----\n",
  "certEc": "-----BEGIN CERTIFICATE-----\nMIICOjCCAeCgAwIBAgIJAN98piJm/ydnMAoGCCqGSM49BAMCMEsxCzAJBgNVBAYT\nAkRFMREwDwYDVQQKDAhYVXRpbCBFQzERMA8GA1UECwwIUGxhdGZvcm0xFjAUBgNV\nBAMMDWVjLnh1dGlsLnRlc3QwHhcNMjYxMTMwMTYyMDAwWhcNMjcwMjI4MTYyMDAw\nWjBLMQswCQYDVQQGEwJERTERMA8GA1UECgwIWFV0aWwgRUMxETAPBgNVBAsMCFBs\nYXRmb3JtMRYwFAYDVQQDDA1lYy54dXRpbC50ZXN0MFkwEwYHKoZIzj0CAQYIKoZI\nzj0DAQcDQgAELf+Efa4pbfUNZoccRGJbNGJWretORydKDRQE8NXFYy8AKRdOJjaR\nDn+CZRTcG/LrzxB7GIWYDkf+o6OV3eepoaOBrDCBqTAMBgNVHRMBAf8EAjAAMA4G\nA1UdDwEB/wQEAwIDiDAdBgNVHSUEFjAUBggrBgEFBQcDAQYIKwYBBQUHAwIwagYD\nVR0RBGMwYYINZWMueHV0aWwudGVzdIIPKi5lYy54dXRpbC50ZXN0hwTAAAIKhxAg\nAQ24AAAAAAAAAAAAAAABgRBhZG1pbkB4dXRpbC50ZXN0hhVodHRwczovL3h1dGls\nLnRlc3QvaWQwCgYIKoZIzj0EAwIDSAAwRQIgU+Tv4i2P9vdBaXc7gHioVMudWBhi\nIy/1h/8u16I0+BECIQDD5p2GIAjHCkZu/LNUn8QxWUcw7F0age1KXLvQ1LFdkw==\n-----END CERTIFICATE-----\n",
  "certEd": "-----BEGIN CERTIFICATE-----\nMIIBHTCB0KADAgECAgUBAgMEBTAFBgMrZXAwGDEWMBQGA1UEAwwNZWQueHV0aWwu\ndGVzdDAeFw0yNjExMzAxNjIwMDhaFw0yNjEyMzAxNjIwMDhaMBgxFjAUBgNVBAMM\nDWVkLnh1dGlsLnRlc3QwKjAFBgMrZXADIQBtO9S21Rv0u39sPl0OJMLJK4162raK\n8Zb0C5Pff9Vkq6M7MDkwGAYDVR0RBBEwD4INZWQueHV0aWwudGVzdDAdBgNVHQ4E\nFgQUaWN77qH6CuT/R4Ry59Gf0qyqyw8wBQYDK2VwA0EA/6CR1Y8/vx5cNsTf+sBt\nXn7qex6uLJuQHoMpqmRzUNnUhHkl6aHeAKPtouUedv+VGoPrywj/A/ffw0nkGnP4\nCQ==\n-----END CERTIFICATE-----\n",
  "csr": "-----BEGIN CERTIFICATE REQUEST-----\nMIIBwDCCAUUCAQAweTELMAkGA1UEBhMCVVMxEzARBgNVBAgMCkNhbGlmb3JuaWEx\nHTAbBgNVBAoMFEV4YW1wbGUgTcO8bGxlciBHbWJIMRcwFQYDVQQDDA5jc3IueHV0\naWwudGVzdDEdMBsGCSqGSIb3DQEJARYOb3BzQHh1dGlsLnRlc3QwdjAQBgcqhkjO\nPQIBBgUrgQQAIgNiAARckHlZ0Hlr4UJ2Fv6ddKE9B8tpN2Uuowabmo0F2aSxPDJk\nr3O0Q8eOAJn0wzejiRZgW38c4UiAoOBH0TTLGW2yAMEC3CXXokD4ivXOglglMwh6\ns4duoRSMT3kfPrU/3XugTTBLBgkqhkiG9w0BCQ4xPjA8MC0GA1UdEQQmMCSCDmNz\nci54dXRpbC50ZXN0ghJ3d3cuY3NyLnh1dGlsLnRlc3QwCwYDVR0PBAQDAgWgMAoG\nCCqGSM49BAMDA2kAMGYCMQDM2twSQw/HkujFe9jjIgTv6va6qVtW0Z+NSxMFerTc\ncWqtHhywPLKw0Kp/Y15ZwHICMQDMYHB4UN4e3rphb9QTC8wccjcK3rldJK+l20Bj\nG7x53SNJmhdFeAFH50Fke7NiOR8=\n-----END CERTIFICATE REQUEST-----\n",
  "jwtRs256": "eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkFkYSBMb3ZlbGFjZSIsImlhdCI6MTUxNjIzOTAyMn0.Lks16MK3ycEIbU_RE3VHsHmXWS8Z92lr5MsPN4FCdrawhhVy9nRWbUsyP2tOnvOsme_WEcKi6o2mRJnZErpjj3nYr7Eb40I1Yv8VfHs1D7XNpEyCSlYbJFNFVHIdSeNNcWTIzEIDaW0GATVuWJNOHuOE1YcxcLDoKpvaa5uu4ln8PkqxLRkNBzJYEcFOF-IFVtgfYobBMfQOg-EyVDDftMUW-VgYaG3B11P0cvUGUjuzQP77tD7ONvldWxQUNf9ucjmFkp0-qFHGz_0tUX-zebmXIpEtpioIEJ5sndr4uTz28tcacwa3kSJrngm9Eg17X2eyhoyuS83puThZdlU_yQ",
  "jwtRsaPub": "-----BEGIN PUBLIC KEY-----\nMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAuCsP0Cx4eMxICpDb9YhS\njF4RXMMOD+LYwd61jHYjBe2Egihv+mUTKh8ZUGVyVzClMFifeWf8nfNfccPn1GWp\nXajBtMNS+VijAZurznRAkWCoR4LXwPoIyRu+aTA41C07RNag9IFASRD0X57f6Wfa\n3EqdzNY1IeuYhmVwb40o+eQpMmV6p9+qDdOvCipzEJ6a8KkXH4KZq52z9v07l8Xg\nFk01u8uXucIh5PwmnDQp4DiCveRV5DrmL3tsIbVRbrRrwZ2IPYutGfIp1I0p9HO0\nUUW9JoTzWGHiS+L7CKYETP1vPYIjq42hgYM5jbIDgNYv/RQYRcX1pzTOz2H9f6gc\n7QIDAQAB\n-----END PUBLIC KEY-----\n",
  "jwtRsaJwk": "{\"kty\":\"RSA\",\"n\":\"uCsP0Cx4eMxICpDb9YhSjF4RXMMOD-LYwd61jHYjBe2Egihv-mUTKh8ZUGVyVzClMFifeWf8nfNfccPn1GWpXajBtMNS-VijAZurznRAkWCoR4LXwPoIyRu-aTA41C07RNag9IFASRD0X57f6Wfa3EqdzNY1IeuYhmVwb40o-eQpMmV6p9-qDdOvCipzEJ6a8KkXH4KZq52z9v07l8XgFk01u8uXucIh5PwmnDQp4DiCveRV5DrmL3tsIbVRbrRrwZ2IPYutGfIp1I0p9HO0UUW9JoTzWGHiS-L7CKYETP1vPYIjq42hgYM5jbIDgNYv_RQYRcX1pzTOz2H9f6gc7Q\",\"e\":\"AQAB\"}",
  "jwtEs256": "eyJhbGciOiJFUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkFkYSBMb3ZlbGFjZSIsImlhdCI6MTUxNjIzOTAyMn0.-m2FLUkt2yMCmJEh8I9Zu5Id9WwQBYcsErVjR7-tNA64b4cXUJ5MyB_mt6_7XTeXjMAKuFtvcR6n0iHCGqID-g",
  "jwtEcPub": "-----BEGIN PUBLIC KEY-----\nMFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE90gFKQOKXH0yYGD64R4A+/YEa5G5\nQbCVV0VGGUy9COMhCJKUAtAlhzcMarHJSXQpvqo0x9ERB/KanaTNJzjVuQ==\n-----END PUBLIC KEY-----\n",
  "jwtEcJwk": "{\"kty\":\"EC\",\"x\":\"90gFKQOKXH0yYGD64R4A-_YEa5G5QbCVV0VGGUy9COM\",\"y\":\"IQiSlALQJYc3DGqxyUl0Kb6qNMfREQfymp2kzSc41bk\",\"crv\":\"P-256\"}",
  "sshRsa": {
    "type": "RSA",
    "pub": "ssh-rsa AAAAB3NzaC1yc2EAAAADAQABAAABAQCv+6Ytm2u67eUMygqnEvbFCXj5ckb7wwCqYjq21CZlO9qIkc7Gcz7tshaRagKi+tRbEQpgmm+tyDdpADSr7tQSGChUfeqvnG0Mjh6Ik7F1pPXKmpuoxWU78gGCa2pSj91UhTr+UGnSPhvJAHWiAGFecXRUmAKObK1YKT6gRzkA4edU4uZIN+bWtOh/OqwuuNaP2B49nB/3SpwSfqM3+/X9NShWnwIC5+tyeR9CE7FyPXEdlvEUVxmeP5w4RLXdnHxTyI11xZZE7znaiA5h1FNsCE8EDsbpP/rr4byCN8YnVYLaBiVK/b/eQeqI0f9WqeMeIJuJELpBDZhJoRa/5OS3 xutil@test\n",
    "fingerprint": "2048 SHA256:Go15OBNl2zezXiYQbK1yBxD1ervD8eREzeYWVqBYCOY xutil@test (RSA)",
    "checkint": 844948054,
    "openssh": "-----BEGIN OPENSSH PRIVATE KEY-----\nb3BlbnNzaC1rZXktdjEAAAAABG5vbmUAAAAEbm9uZQAAAAAAAAABAAABFwAAAAdzc2gtcn\nNhAAAAAwEAAQAAAQEAr/umLZtruu3lDMoKpxL2xQl4+XJG+8MAqmI6ttQmZTvaiJHOxnM+\n7bIWkWoCovrUWxEKYJpvrcg3aQA0q+7UEhgoVH3qr5xtDI4eiJOxdaT1ypqbqMVlO/IBgm\ntqUo/dVIU6/lBp0j4byQB1ogBhXnF0VJgCjmytWCk+oEc5AOHnVOLmSDfm1rTofzqsLrjW\nj9gePZwf90qcEn6jN/v1/TUoVp8CAufrcnkfQhOxcj1xHZbxFFcZnj+cOES13Zx8U8iNdc\nWWRO852ogOYdRTbAhPBA7G6T/66+G8gjfGJ1WC2gYlSv2/3kHqiNH/VqnjHiCbiRC6QQ2Y\nSaEWv+TktwAAA8AyXOJWMlziVgAAAAdzc2gtcnNhAAABAQCv+6Ytm2u67eUMygqnEvbFCX\nj5ckb7wwCqYjq21CZlO9qIkc7Gcz7tshaRagKi+tRbEQpgmm+tyDdpADSr7tQSGChUfeqv\nnG0Mjh6Ik7F1pPXKmpuoxWU78gGCa2pSj91UhTr+UGnSPhvJAHWiAGFecXRUmAKObK1YKT\n6gRzkA4edU4uZIN+bWtOh/OqwuuNaP2B49nB/3SpwSfqM3+/X9NShWnwIC5+tyeR9CE7Fy\nPXEdlvEUVxmeP5w4RLXdnHxTyI11xZZE7znaiA5h1FNsCE8EDsbpP/rr4byCN8YnVYLaBi\nVK/b/eQeqI0f9WqeMeIJuJELpBDZhJoRa/5OS3AAAAAwEAAQAAAQBppUmykV4P/uaFUfkp\nKWJJERG1thvU4dDReFzFCwDtvwvG9rlKOz8o1MNlkl1419mJveYb7jpi+hIBj+UO3jYjkq\nsLZffwapiwc9Tyqq9a76e6dCxEGhRW80Zis/dFDyaQqdarezy7wRtPBF6Z3V6WosdyTTsj\noyxBA6mb8IXQ983dk/5PSru1uBZF+hXD4kZuKKqeLu88jIbTmBmU69P+xmgOjpVO6oJ8VN\nbb8tIORHniy2BMj3ChJ1frCqZ7SVIA6UnzmbhMaVzL/ANeZrwK0FWi8p5G74Pe7k1LmVIb\nm8Aq0u1LOcSXEiHJm3F5d/vFfLxWg8HEjbR1VlyrCvcxAAAAgQCCkJw1jaMmBqwGIuhglo\nJpDmMEkjB7ZbN3QawbUloatEzDPTszsSmJFVAXgyDmpT4dRFoJ44tXbIOJ2e3s52PjCPdc\nMFEvMHcosVsB/ebOwQ3AIX+asUy6eYnYTeY8XAVkT8rdaXg4PUb/WtKVMGBAIc4isLUnBr\n1ixQN8z9QDxAAAAIEA1cUk7ib7z68PkNjkKuBLi3S0Sm41vqOG2dkXTxSgu4R2y2AUeLoy\n+ZeldAYPqH5Vy+HHJZcEyqrBgMXGSXCi4G0ilmkW+5ROZoauxiw/7FdASwDFfJYV7xKXgb\nFNtB9mqnifCyubAp8uiN9cfzX/bzNdpjlOGERtX5rMKW9eMtkAAACBANK/heF26r98Gz88\nTK5wMNsAs67OeOwLTJUzzuW/s239OjxRe8yP1av1fxQJGf7i084TVlSW/iqw426LRltddR\nnhC0IqZq2LyDDUPmCJKpXAXXtwLVyCCoc6sLR+yybT0gIa9xeIKLSjiy41D//MsQ5DeRY6\nbHKGDfQKqG7WePoPAAAACnh1dGlsQHRlc3Q=\n-----END OPENSSH PRIVATE KEY-----\n",
    "pkcs8": "-----BEGIN PRIVATE KEY-----\nMIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQCv+6Ytm2u67eUM\nygqnEvbFCXj5ckb7wwCqYjq21CZlO9qIkc7Gcz7tshaRagKi+tRbEQpgmm+tyDdp\nADSr7tQSGChUfeqvnG0Mjh6Ik7F1pPXKmpuoxWU78gGCa2pSj91UhTr+UGnSPhvJ\nAHWiAGFecXRUmAKObK1YKT6gRzkA4edU4uZIN+bWtOh/OqwuuNaP2B49nB/3SpwS\nfqM3+/X9NShWnwIC5+tyeR9CE7FyPXEdlvEUVxmeP5w4RLXdnHxTyI11xZZE7zna\niA5h1FNsCE8EDsbpP/rr4byCN8YnVYLaBiVK/b/eQeqI0f9WqeMeIJuJELpBDZhJ\noRa/5OS3AgMBAAECggEAaaVJspFeD/7mhVH5KSliSRERtbYb1OHQ0XhcxQsA7b8L\nxva5Sjs/KNTDZZJdeNfZib3mG+46YvoSAY/lDt42I5KrC2X38GqYsHPU8qqvWu+n\nunQsRBoUVvNGYrP3RQ8mkKnWq3s8u8EbTwRemd1elqLHck07I6MsQQOpm/CF0PfN\n3ZP+T0q7tbgWRfoVw+JGbiiqni7vPIyG05gZlOvT/sZoDo6VTuqCfFTW2/LSDkR5\n4stgTI9woSdX6wqme0lSAOlJ85m4TGlcy/wDXma8CtBVovKeRu+D3u5NS5lSG5vA\nKtLtSznElxIhyZtxeXf7xXy8VoPBxI20dVZcqwr3MQKBgQDVxSTuJvvPrw+Q2OQq\n4EuLdLRKbjW+o4bZ2RdPFKC7hHbLYBR4ujL5l6V0Bg+oflXL4ccllwTKqsGAxcZJ\ncKLgbSKWaRb7lE5mhq7GLD/sV0BLAMV8lhXvEpeBsU20H2aqeJ8LK5sCny6I31x/\nNf9vM12mOU4YRG1fmswpb14y2QKBgQDSv4Xhduq/fBs/PEyucDDbALOuznjsC0yV\nM87lv7Nt/To8UXvMj9Wr9X8UCRn+4tPOE1ZUlv4qsONui0ZbXXUZ4QtCKmati8gw\n1D5giSqVwF17cC1cggqHOrC0fssm09ICGvcXiCi0o4suNQ//zLEOQ3kWOmxyhg30\nCqhu1nj6DwKBgFg6oxBsJJhGT61f52RO6L8pLtRdgm8pfRniwP0RrXlXpdQw1qIx\nb6KWVWJ6sfHAGtcoW5KHLyIasfzdJAbhp0fro0/jFepF/snQIsiGMOfx5wZNzjSq\nmWjwCnor3L9QCoanfDUXDUZavtEdJ0cV2VRjJe7aTgI0E9RWxpb/cSiZAoGAIFZS\n7K2ah5c7dxCBk6KTXIdXCtOTqmRxc9NnQ8mOdqoMbYTzQggv+RrKTQC4hGu5pD1D\nWedxSIur2iJ0wUAt37KwT47CAo8YQKXQjG9/oUrLDU3BKBisFOPkiU2LToHiD4Cj\nuXCjDlSp3oU110JJSK8BvW9phIkdSvz3q0otdfECgYEAgpCcNY2jJgasBiLoYJaC\naQ5jBJIwe2Wzd0GsG1JaGrRMwz07M7EpiRVQF4Mg5qU+HURaCeOLV2yDidnt7Odj\n4wj3XDBRLzB3KLFbAf3mzsENwCF/mrFMunmJ2E3mPFwFZE/K3Wl4OD1G/1rSlTBg\nQCHOIrC1Jwa9YsUDfM/UA8Q=\n-----END PRIVATE KEY-----\n",
    "spki": "-----BEGIN PUBLIC KEY-----\nMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAr/umLZtruu3lDMoKpxL2\nxQl4+XJG+8MAqmI6ttQmZTvaiJHOxnM+7bIWkWoCovrUWxEKYJpvrcg3aQA0q+7U\nEhgoVH3qr5xtDI4eiJOxdaT1ypqbqMVlO/IBgmtqUo/dVIU6/lBp0j4byQB1ogBh\nXnF0VJgCjmytWCk+oEc5AOHnVOLmSDfm1rTofzqsLrjWj9gePZwf90qcEn6jN/v1\n/TUoVp8CAufrcnkfQhOxcj1xHZbxFFcZnj+cOES13Zx8U8iNdcWWRO852ogOYdRT\nbAhPBA7G6T/66+G8gjfGJ1WC2gYlSv2/3kHqiNH/VqnjHiCbiRC6QQ2YSaEWv+Tk\ntwIDAQAB\n-----END PUBLIC KEY-----\n"
  },
  "sshEd": {
    "type": "ED25519",
    "pub": "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAINM0KNDPC6fsjW7LU+e/Zaj7Nc7kkMF68xAvMUiVZbYt deploy key\n",
    "fingerprint": "256 SHA256:lKeP2n84XeiD9qKCwLXXrbRuJUTFS29YzPy1dMgRcOA deploy key (ED25519)",
    "checkint": 1888657928,
    "openssh": "-----BEGIN OPENSSH PRIVATE KEY-----\nb3BlbnNzaC1rZXktdjEAAAAABG5vbmUAAAAEbm9uZQAAAAAAAAABAAAAMwAAAAtzc2gtZW\nQyNTUxOQAAACDTNCjQzwun7I1uy1Pnv2Wo+zXO5JDBevMQLzFIlWW2LQAAAJBwkqIIcJKi\nCAAAAAtzc2gtZWQyNTUxOQAAACDTNCjQzwun7I1uy1Pnv2Wo+zXO5JDBevMQLzFIlWW2LQ\nAAAEDxUU0kGpKXdKT9/O4f7mtsRYbahFbQ8OLpHRTaFyGgrtM0KNDPC6fsjW7LU+e/Zaj7\nNc7kkMF68xAvMUiVZbYtAAAACmRlcGxveSBrZXkBAgM=\n-----END OPENSSH PRIVATE KEY-----\n",
    "pkcs8": "-----BEGIN PRIVATE KEY-----\nMC4CAQAwBQYDK2VwBCIEIPFRTSQakpd0pP387h/ua2xFhtqEVtDw4ukdFNoXIaCu\n-----END PRIVATE KEY-----\n",
    "spki": "-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEA0zQo0M8Lp+yNbstT579lqPs1zuSQwXrzEC8xSJVlti0=\n-----END PUBLIC KEY-----\n"
  }
};

/** Pure helpers from a page: the code between `// name:start` and `// name:end`, transpiled and imported. */
async function load(file, marker, names) {
  const src = readFileSync(file, 'utf8');
  const start = src.indexOf(`// ${marker}:start`);
  const end = src.indexOf(`// ${marker}:end`);
  if (start === -1 || end === -1) throw new Error(`${file}: markers for "${marker}" not found`);
  const js = ts.transpileModule(src.slice(start, end) + `\nexport { ${names.join(', ')} };`, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  return import('data:text/javascript,' + encodeURIComponent(js));
}

let bad = 0;
let total = 0;
const eq = (name, got, want) => {
  total++;
  if (JSON.stringify(got) !== JSON.stringify(want)) {
    bad++;
    console.log('FAIL', name, '\n  got ', JSON.stringify(got), '\n  want', JSON.stringify(want));
  }
};
/** The call must reject, and when `pattern` is given the message must match it. */
const throws = async (name, fn, pattern) => {
  total++;
  try {
    await fn();
    bad++;
    console.log('FAIL', name, '\n  did not throw');
  } catch (e) {
    if (pattern && !pattern.test(e.message)) {
      bad++;
      console.log('FAIL', name, '\n  wrong error:', e.message);
    }
  }
};
const ascii = (s) => new TextEncoder().encode(s);
const pemBody = (pem) => pem.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
const pemDer = (pem) => Buffer.from(pemBody(pem), 'base64');

/* ---- TOTP ---------------------------------------------------------------- */
{
  const { base32Decode, base32Encode, hotp, totp, parseOtpauth, buildOtpauth, randomSecret } = await load('src/pages/Encode-Decode/TotpGenerator.tsx', 'totp', [
    'base32Decode',
    'base32Encode',
    'hotp',
    'totp',
    'parseOtpauth',
    'buildOtpauth',
    'randomSecret',
  ]);

  // RFC 4648 §10 test vectors (padding dropped, as secrets are written).
  for (const [plain, encoded] of [['f', 'MY'], ['fo', 'MZXQ'], ['foo', 'MZXW6'], ['foob', 'MZXW6YQ'], ['fooba', 'MZXW6YTB'], ['foobar', 'MZXW6YTBOI']]) {
    eq(`base32 encode ${plain}`, base32Encode(ascii(plain)), encoded);
    eq(`base32 decode ${encoded}`, Buffer.from(base32Decode(encoded)).toString(), plain);
  }
  eq('base32 decode tolerates padding, case, spaces, hyphens', Buffer.from(base32Decode('mzxw 6ytb-oi======')).toString(), 'foobar');
  await throws('base32 rejects 1, 8, 0, 9', () => base32Decode('MZXW1'), /not a Base32 character/);
  await throws('base32 rejects a secret with no whole byte', () => base32Decode('M'));

  // RFC 4226 Appendix D: secret "12345678901234567890", counters 0 to 9.
  const seed20 = ascii('12345678901234567890');
  eq('RFC 6238 seed in Base32', base32Encode(seed20), 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
  const rfc4226 = ['755224', '287082', '359152', '969429', '338314', '254676', '287922', '162583', '399871', '520489'];
  for (let c = 0; c < rfc4226.length; c++) eq(`HOTP counter ${c}`, await hotp(seed20, c, 6, 'SHA1'), rfc4226[c]);

  // RFC 6238 Appendix B: 8 digits, 30 s steps, seeds of 20, 32 and 64 bytes.
  const seeds = { SHA1: seed20, SHA256: ascii('12345678901234567890123456789012'), SHA512: ascii('1234567890123456789012345678901234567890123456789012345678901234') };
  const rfc6238 = [
    [59, '94287082', '46119246', '90693936'],
    [1111111109, '07081804', '68084774', '25091201'],
    [1111111111, '14050471', '67062674', '99943326'],
    [1234567890, '89005924', '91819424', '93441116'],
    [2000000000, '69279037', '90698825', '38618901'],
    [20000000000, '65353130', '77737706', '47863826'],
  ];
  for (const [time, sha1, sha256, sha512] of rfc6238) {
    eq(`TOTP SHA1 @${time}`, await totp(seeds.SHA1, time, 30, 8, 'SHA1'), sha1);
    eq(`TOTP SHA256 @${time}`, await totp(seeds.SHA256, time, 30, 8, 'SHA256'), sha256);
    eq(`TOTP SHA512 @${time}`, await totp(seeds.SHA512, time, 30, 8, 'SHA512'), sha512);
  }
  // Six digits are the low six of the same truncation, and the code holds for the whole period.
  eq('TOTP 6 digits @59', await totp(seeds.SHA1, 59, 30, 6, 'SHA1'), '287082');
  eq('TOTP same code across a period', await totp(seeds.SHA1, 30, 30, 8, 'SHA1'), '94287082');
  eq('TOTP period 60 @119 is counter 1', await totp(seeds.SHA1, 119, 60, 6, 'SHA1'), rfc4226[1]);
  // A counter above 2^32 must fill the high word: independent HMAC with node:crypto.
  {
    const counter = 2 ** 32 + 5;
    const msg = Buffer.alloc(8);
    msg.writeBigUInt64BE(BigInt(counter));
    const mac = createHmac('sha1', Buffer.from(seed20)).update(msg).digest();
    const at = mac[19] & 15;
    eq('HOTP 64-bit counter', await hotp(seed20, counter, 6, 'SHA1'), String((mac.readUInt32BE(at) & 0x7fffffff) % 1e6).padStart(6, '0'));
  }

  // Key URI format, with the example from the Google Authenticator wiki.
  eq('otpauth parse', parseOtpauth('otpauth://totp/Example:alice@google.com?secret=JBSWY3DPEHPK3PXP&issuer=Example'), {
    secret: 'JBSWY3DPEHPK3PXP',
    issuer: 'Example',
    account: 'alice@google.com',
    digits: 6,
    period: 30,
    algorithm: 'SHA1',
  });
  eq('otpauth parse with options and escapes', parseOtpauth('otpauth://totp/ACME%20Co:john.doe@email.com?secret=HXDMVJECJJWSRB3HWIZR4IFUGFTMXBOZ&issuer=ACME%20Co&algorithm=sha512&digits=8&period=60'), {
    secret: 'HXDMVJECJJWSRB3HWIZR4IFUGFTMXBOZ',
    issuer: 'ACME Co',
    account: 'john.doe@email.com',
    digits: 8,
    period: 60,
    algorithm: 'SHA512',
  });
  eq('otpauth parse without issuer', parseOtpauth('otpauth://totp/bob?secret=MZXW6YTBOI').issuer, '');
  eq('otpauth build', buildOtpauth({ secret: 'JBSWY3DPEHPK3PXP', issuer: 'ACME Co', account: 'alice@example.com', digits: 6, period: 30, algorithm: 'SHA1' }), 'otpauth://totp/ACME%20Co:alice%40example.com?secret=JBSWY3DPEHPK3PXP&issuer=ACME%20Co&algorithm=SHA1&digits=6&period=30');
  eq('otpauth build without issuer or account', buildOtpauth({ secret: 'MZXW6YTBOI', issuer: '', account: '', digits: 8, period: 60, algorithm: 'SHA256' }), 'otpauth://totp/?secret=MZXW6YTBOI&algorithm=SHA256&digits=8&period=60');
  await throws('otpauth rejects hotp', () => parseOtpauth('otpauth://hotp/x?secret=MZXW6YTBOI&counter=1'), /time-based/);
  await throws('otpauth rejects a missing secret', () => parseOtpauth('otpauth://totp/x?issuer=y'), /no secret/);
  await throws('otpauth rejects 7 digits', () => parseOtpauth('otpauth://totp/x?secret=MZXW6YTBOI&digits=7'));
  await throws('otpauth rejects MD5', () => parseOtpauth('otpauth://totp/x?secret=MZXW6YTBOI&algorithm=MD5'));
  await throws('otpauth rejects other text', () => parseOtpauth('https://example.com'));
  const secret = randomSecret();
  eq('random secret is 32 Base32 characters', /^[A-Z2-7]{32}$/.test(secret), true);
  eq('random secret is 160 bits', base32Decode(secret).length, 20);
  eq('random secrets differ', randomSecret() === secret, false);
}

/* ---- JWT ----------------------------------------------------------------- */
{
  const { signJwt, verifyJwt, secretBytes } = await load('src/pages/Encode-Decode/JwtEncoder.tsx', 'jwt', ['signJwt', 'verifyJwt', 'secretBytes']);

  // The jwt.io default token: HS256, secret "your-256-bit-secret".
  const JWT_IO = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c';
  const header = '{\n  "alg": "HS256",\n  "typ": "JWT"\n}';
  const payload = '{ "sub": "1234567890", "name": "John Doe", "iat": 1516239022 }';
  eq('HS256 sign reproduces the jwt.io token', await signJwt(header, payload, secretBytes('your-256-bit-secret', false)), JWT_IO);
  const ok = await verifyJwt(JWT_IO, 'your-256-bit-secret', false);
  eq('HS256 verify', [ok.valid, ok.alg, ok.exp, ok.nbf], [true, 'HS256', null, null]);
  eq('HS256 verify shows the payload', JSON.parse(ok.payload), { sub: '1234567890', name: 'John Doe', iat: 1516239022 });
  eq('HS256 verify accepts a Bearer prefix', (await verifyJwt(`Bearer ${JWT_IO}\n`, 'your-256-bit-secret', false)).valid, true);
  eq('HS256 wrong secret', (await verifyJwt(JWT_IO, 'your-256-bit-secreT', false)).valid, false);
  const [h, p, s] = JWT_IO.split('.');
  const forged = Buffer.from('{"sub":"1234567890","name":"John Doe","iat":1516239022,"admin":true}').toString('base64url');
  eq('HS256 changed payload', (await verifyJwt(`${h}.${forged}.${s}`, 'your-256-bit-secret', false)).valid, false);
  eq('HS256 truncated signature', (await verifyJwt(`${h}.${p}.${s.slice(0, -4)}`, 'your-256-bit-secret', false)).valid, false);

  // RFC 7515 Appendix A.1: HS256 with a Base64URL key, and a header that is not compact JSON.
  const RFC7515 = 'eyJ0eXAiOiJKV1QiLA0KICJhbGciOiJIUzI1NiJ9.eyJpc3MiOiJqb2UiLA0KICJleHAiOjEzMDA4MTkzODAsDQogImh0dHA6Ly9leGFtcGxlLmNvbS9pc19yb290Ijp0cnVlfQ.dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk';
  const RFC7515_KEY = 'AyM1SysPpbyDfgZld3umj1qzKObwVMkoqQ-EstJQLr_T-1qS0gZH75aKtMN3Yj0iPS4hcgUuTwjAzZr1Z9CAow';
  const rfc = await verifyJwt(RFC7515, RFC7515_KEY, true);
  eq('RFC 7515 A.1 verify with a Base64 secret', [rfc.valid, rfc.exp], [true, 1300819380]);
  eq('RFC 7515 A.1 fails when the key is read as text', (await verifyJwt(RFC7515, RFC7515_KEY, false)).valid, false);

  // HS384 and HS512 against node:crypto.
  for (const [alg, hash] of [['HS384', 'sha384'], ['HS512', 'sha512']]) {
    const token = await signJwt(`{"alg":"${alg}","typ":"JWT"}`, '{"sub":"é","n":1}', secretBytes('s3cr3t', false));
    const [th, tp, tsig] = token.split('.');
    eq(`${alg} header`, Buffer.from(th, 'base64url').toString(), `{"alg":"${alg}","typ":"JWT"}`);
    eq(`${alg} payload is UTF-8`, Buffer.from(tp, 'base64url').toString(), '{"sub":"é","n":1}');
    eq(`${alg} signature`, tsig, createHmac(hash, 's3cr3t').update(`${th}.${tp}`).digest('base64url'));
    eq(`${alg} verify`, (await verifyJwt(token, 's3cr3t', false)).valid, true);
  }
  eq('sign with a Base64 secret', (await signJwt(header, payload, secretBytes(Buffer.from('your-256-bit-secret').toString('base64'), true))), JWT_IO);
  await throws('sign rejects RS256', () => signJwt('{"alg":"RS256"}', payload, ascii('x')), /HMAC only/);
  await throws('sign rejects a broken payload', () => signJwt(header, '{"sub":', ascii('x')), /payload is not valid JSON/);
  await throws('sign rejects an array payload', () => signJwt(header, '[1]', ascii('x')), /must be a JSON object/);
  await throws('sign rejects an empty secret', () => signJwt(header, payload, ascii('')));
  await throws('secret rejects bad Base64', () => secretBytes('not base64!', true), /not valid Base64/);

  // RS256 (signed by `openssl dgst -sha256 -sign`) and ES256 (node:crypto, IEEE P1363 signature).
  eq('RS256 verify with PEM', (await verifyJwt(FX.jwtRs256, FX.jwtRsaPub, false)).valid, true);
  eq('RS256 verify with JWK', (await verifyJwt(FX.jwtRs256, FX.jwtRsaJwk, false)).valid, true);
  eq('ES256 verify with PEM', (await verifyJwt(FX.jwtEs256, FX.jwtEcPub, false)).valid, true);
  eq('ES256 verify with JWK', (await verifyJwt(FX.jwtEs256, FX.jwtEcJwk, false)).valid, true);
  eq('ES256 verify ignores alg/use hints in the JWK', (await verifyJwt(FX.jwtEs256, JSON.stringify({ ...JSON.parse(FX.jwtEcJwk), use: 'enc', alg: 'ES384', kid: '1' }), false)).valid, true);
  const flip = (token) => {
    const [a, b, c] = token.split('.');
    const sig = Buffer.from(c, 'base64url');
    sig[10] ^= 1;
    return `${a}.${b}.${sig.toString('base64url')}`;
  };
  eq('RS256 altered signature', (await verifyJwt(flip(FX.jwtRs256), FX.jwtRsaPub, false)).valid, false);
  eq('ES256 altered signature', (await verifyJwt(flip(FX.jwtEs256), FX.jwtEcPub, false)).valid, false);
  {
    const [a, , c] = FX.jwtRs256.split('.');
    eq('RS256 changed payload', (await verifyJwt(`${a}.${forged}.${c}`, FX.jwtRsaPub, false)).valid, false);
  }
  await throws('RS256 with an EC key', () => verifyJwt(FX.jwtRs256, FX.jwtEcPub, false), /RSA public key/);
  await throws('ES256 with an RSA key', () => verifyJwt(FX.jwtEs256, FX.jwtRsaPub, false), /EC P-256 public key/);
  await throws('RS256 with a secret instead of a key', () => verifyJwt(FX.jwtRs256, 'your-256-bit-secret', false), /BEGIN PUBLIC KEY/);
  await throws('refuses a private key', () => verifyJwt(FX.jwtRs256, '-----BEGIN PRIVATE KEY-----\nMIIB\n-----END PRIVATE KEY-----', false), /private key/);
  // An RS256 token re-signed as HS256 with the public key as the secret is the classic confusion attack; the tool must treat it as HS256, and say so.
  eq('alg comes from the header', (await verifyJwt(JWT_IO, FX.jwtRsaPub, false)).alg, 'HS256');
  await throws('alg none', () => verifyJwt(`${Buffer.from('{"alg":"none"}').toString('base64url')}.${p}.`, 'x', false), /unsigned/);
  await throws('unsupported alg', () => verifyJwt(`${Buffer.from('{"alg":"PS256"}').toString('base64url')}.${p}.${s}`, 'x', false), /not supported/);
  await throws('two parts', () => verifyJwt(`${h}.${p}`, 'x', false), /three/);
  await throws('header is not JSON', () => verifyJwt(`abc.${p}.${s}`, 'x', false));
}

/* ---- Certificates -------------------------------------------------------- */
{
  const { decodeDer, decodeAll, pemBlocks, validity, describeKey, toPem, serialHex } = await load('src/pages/Encode-Decode/CertificateDecoder.tsx', 'cert', ['decodeDer', 'decodeAll', 'pemBlocks', 'validity', 'describeKey', 'toPem', 'serialHex']);
  const none = { san: [], basicConstraints: '', keyUsage: [], extKeyUsage: [], subjectKeyId: '', authorityKeyId: '', other: [] };

  // Expected values are transcribed from `openssl x509 -noout -text -serial -fingerprint` on the same files.
  const [rsa] = await decodeAll(FX.certRsa);
  eq('RSA cert', rsa, {
    kind: 'certificate',
    version: 3,
    serial: 'BFD1B8292C7925DA',
    subject: 'C=GB, ST=England, L=London, O=XUtil Test Ltd, CN=rsa.xutil.test',
    issuer: 'C=GB, ST=England, L=London, O=XUtil Test Ltd, CN=rsa.xutil.test',
    notBefore: '2026-11-30T16:20:00.000Z',
    notAfter: '2027-11-30T16:20:00.000Z',
    key: { algorithm: 'RSA', bits: 2048 },
    signatureAlgorithm: 'sha256WithRSAEncryption',
    extensions: { ...none, basicConstraints: 'CA:TRUE, pathlen:1', keyUsage: ['Certificate Sign', 'CRL Sign'], subjectKeyId: '70:D6:4C:1D:2F:55:42:AF:C4:A3:EF:F1:56:2E:31:6D:FB:A5:CA:84' },
    sha1: 'E3:4B:2F:C0:E0:E8:04:E1:D6:85:7A:47:D3:52:EA:66:08:4E:83:E3',
    sha256: '1B:26:03:03:CC:AB:33:28:85:56:43:8D:5D:A0:F5:19:70:7A:DC:3C:4E:17:2C:16:6D:CB:47:AB:55:0C:E7:74',
  });
  eq('RSA key label', describeKey(rsa.key), 'RSA · 2048 bit');

  const [ec] = await decodeAll(FX.certEc);
  eq('EC cert', ec, {
    kind: 'certificate',
    version: 3,
    serial: 'DF7CA62266FF2767',
    subject: 'C=DE, O=XUtil EC, OU=Platform, CN=ec.xutil.test',
    issuer: 'C=DE, O=XUtil EC, OU=Platform, CN=ec.xutil.test',
    notBefore: '2026-11-30T16:20:00.000Z',
    notAfter: '2027-02-28T16:20:00.000Z',
    key: { algorithm: 'EC', curve: 'P-256 (prime256v1)', bits: 256 },
    signatureAlgorithm: 'ecdsa-with-SHA256',
    extensions: {
      ...none,
      san: ['DNS:ec.xutil.test', 'DNS:*.ec.xutil.test', 'IP:192.0.2.10', 'IP:2001:db8::1', 'email:admin@xutil.test', 'URI:https://xutil.test/id'],
      basicConstraints: 'CA:FALSE',
      keyUsage: ['Digital Signature', 'Key Agreement'],
      extKeyUsage: ['TLS Web Server Authentication', 'TLS Web Client Authentication'],
    },
    sha1: 'B4:03:C3:68:6A:51:5F:A7:8F:21:B9:32:E0:0A:4E:77:33:D7:65:9F',
    sha256: '44:A2:81:4D:81:DE:C8:1F:22:DF:5E:16:E8:A9:88:0F:F6:6B:3D:65:9D:F8:8D:9B:2B:D0:F3:9A:27:07:AE:53',
  });
  eq('EC key label', describeKey(ec.key), 'EC · P-256 (prime256v1) · 256 bit');

  const [ed] = await decodeAll(FX.certEd);
  eq('Ed25519 cert', ed, {
    kind: 'certificate',
    version: 3,
    serial: '0102030405',
    subject: 'CN=ed.xutil.test',
    issuer: 'CN=ed.xutil.test',
    notBefore: '2026-11-30T16:20:08.000Z',
    notAfter: '2026-12-30T16:20:08.000Z',
    key: { algorithm: 'Ed25519', bits: 256 },
    signatureAlgorithm: 'ED25519',
    extensions: { ...none, san: ['DNS:ed.xutil.test'], subjectKeyId: '69:63:7B:EE:A1:FA:0A:E4:FF:47:84:72:E7:D1:9F:D2:AC:AA:CB:0F' },
    sha1: '59:1E:23:9C:BF:14:F6:E9:0E:8F:6F:0B:56:6E:9A:47:A1:62:08:28',
    sha256: '9C:3C:44:FE:6A:A7:6B:5F:42:1C:69:B9:0C:7A:8E:AF:3D:FE:28:AA:DE:3F:C6:BC:22:3B:C6:48:D4:ED:AC:F5',
  });

  // `openssl req -noout -text` on the CSR; the subject holds a UTF-8 organisation name.
  const [csr] = await decodeAll(FX.csr);
  eq('CSR', csr, {
    kind: 'csr',
    version: 1,
    serial: '',
    subject: 'C=US, ST=California, O=Example Müller GmbH, CN=csr.xutil.test, emailAddress=ops@xutil.test',
    issuer: '',
    notBefore: null,
    notAfter: null,
    key: { algorithm: 'EC', curve: 'P-384 (secp384r1)', bits: 384 },
    signatureAlgorithm: 'ecdsa-with-SHA384',
    extensions: { ...none, san: ['DNS:csr.xutil.test', 'DNS:www.csr.xutil.test'], keyUsage: ['Digital Signature', 'Key Encipherment'] },
    sha1: '',
    sha256: '',
  });

  // Input forms: DER, bare Base64, several blocks, DER → PEM.
  const der = pemDer(FX.certEc);
  eq('DER input matches PEM', JSON.stringify(decodeDer(new Uint8Array(der))), JSON.stringify({ ...ec, sha1: undefined, sha256: undefined }));
  eq('bare Base64 input', (await decodeAll(pemBody(FX.certEc)))[0].serial, 'DF7CA62266FF2767');
  eq('a bundle decodes every block in order', (await decodeAll(`${FX.certRsa}\nsome text\n${FX.csr}${FX.certEc}`)).map((e) => `${e.kind}:${e.subject.split('CN=')[1].split(',')[0]}`), ['certificate:rsa.xutil.test', 'csr:csr.xutil.test', 'certificate:ec.xutil.test']);
  eq('DER to PEM is the openssl file', toPem('CERTIFICATE', new Uint8Array(der)), FX.certEc);
  eq('PEM blocks found', pemBlocks(FX.certRsa + FX.certEc).length, 2);
  await throws('refuses a private key block', () => pemBlocks('-----BEGIN PRIVATE KEY-----\nMIIB\n-----END PRIVATE KEY-----'), /PRIVATE KEY block, not a certificate/);
  await throws('refuses plain text', () => pemBlocks('hello world'), /No certificate found/);
  await throws('refuses bad Base64 in a block', () => pemBlocks('-----BEGIN CERTIFICATE-----\n@@@\n-----END CERTIFICATE-----'), /not valid Base64/);
  await throws('truncated DER', () => decodeDer(new Uint8Array(der.subarray(0, 200))), /cut short/);
  await throws('DER that is not a certificate', () => decodeDer(Uint8Array.of(0x30, 0x03, 0x02, 0x01, 0x05)), /not a well-formed/);
  // A public key is DER too, but not a certificate.
  await throws('SPKI is not a certificate', () => decodeDer(new Uint8Array(pemDer(FX.jwtEcPub))), /not a well-formed/);

  // A real root in the macOS bundle has a negative serial; openssl prints it as sign and magnitude.
  eq('negative serial', serialHex(Uint8Array.from(Buffer.from('EE2B3DEBD421DE14A862AC04F3DDC401', 'hex'))), '-11D4C2142BDE21EB579D53FB0C223BFF');
  eq('negative serial with a carry', serialHex(Uint8Array.of(0xff, 0x00)), '-0100');
  eq('serial drops the sign-guard zero', serialHex(Uint8Array.of(0x00, 0xdf, 0x7c)), 'DF7C');

  const day = 86_400_000;
  const [from, to] = [new Date('2026-11-30T16:20:00Z'), new Date('2027-02-28T16:20:00Z')];
  eq('validity: 90-day certificate on its first day', validity(from, to, from.getTime()), { state: 'valid', days: 90 });
  eq('validity: last hour', validity(from, to, to.getTime() - 3_600_000), { state: 'valid', days: 0 });
  eq('validity: expired', validity(from, to, to.getTime() + 2.5 * day), { state: 'expired', days: 2 });
  eq('validity: not yet valid', validity(from, to, from.getTime() - 1.5 * day), { state: 'pending', days: 2 });
}

/* ---- SAML ---------------------------------------------------------------- */
{
  const { analyse, decodeTransport, formatXml, parseXml, conditionState } = await load('src/pages/Encode-Decode/SamlDecoder.tsx', 'saml', ['analyse', 'decodeTransport', 'formatXml', 'parseXml', 'conditionState']);

  const REQUEST_XML =
    '<samlp:AuthnRequest xmlns:samlp="urn:oasis:names:tc:SAML:2.0:protocol" xmlns:saml="urn:oasis:names:tc:SAML:2.0:assertion" ID="_req42" Version="2.0" IssueInstant="2026-11-30T09:59:00Z" Destination="https://idp.example.com/sso" AssertionConsumerServiceURL="https://sp.example.com/acs" ProtocolBinding="urn:oasis:names:tc:SAML:2.0:bindings:HTTP-POST"><saml:Issuer>https://sp.example.com/metadata</saml:Issuer><samlp:NameIDPolicy Format="urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress" AllowCreate="true"/></samlp:AuthnRequest>';
  // REQUEST_XML deflated by Python's zlib (wbits=-15), then Base64: the redirect binding as an IdP receives it.
  const REQUEST_DEFLATED =
    'fZFLT8MwEIT/iuV7XuUh1UoihVaISgUiGjhwQSZZqCU/Uu8Gyr/HpCDaQ3udnU+zs5ujNLoX1UBr+wCbAZDY1miLYhwUfPBWOIkKhZUGUFArVtXtUkziVPTekWud5nvIaUIigiflLGeLecFfPGzOJ5w9gccgFjx4wgRxgIVFkpaClE4uoyyLztImnYqLqUjTZ87mYVFlJY3UmqhHkSSq62PYStNriFtnEkTHWfUXOXMWBwN+Bf5DtfD4sPwn8RCULXJW/7a7UrZT9v10sdedCcVN09RRfb9qeJn/3EOMbXx5JMkAyU6SzJN9c777yl2IWcxrp1X7xa6dN5KOb5HF2aioLnobrQKMVLrqOg8Y6lRau8+ZB0lQcPID8KTcpR6+v/wG';
  const REQUEST_FORMATTED = [
    '<samlp:AuthnRequest xmlns:samlp="urn:oasis:names:tc:SAML:2.0:protocol" xmlns:saml="urn:oasis:names:tc:SAML:2.0:assertion" ID="_req42" Version="2.0" IssueInstant="2026-11-30T09:59:00Z" Destination="https://idp.example.com/sso" AssertionConsumerServiceURL="https://sp.example.com/acs" ProtocolBinding="urn:oasis:names:tc:SAML:2.0:bindings:HTTP-POST">',
    '  <saml:Issuer>https://sp.example.com/metadata</saml:Issuer>',
    '  <samlp:NameIDPolicy Format="urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress" AllowCreate="true"/>',
    '</samlp:AuthnRequest>',
  ].join('\n');

  const RESPONSE_XML = `<?xml version="1.0" encoding="UTF-8"?>
<samlp:Response xmlns:samlp="urn:oasis:names:tc:SAML:2.0:protocol" xmlns:saml="urn:oasis:names:tc:SAML:2.0:assertion" ID="_resp1" Version="2.0" IssueInstant="2026-11-30T10:00:00Z" Destination="https://sp.example.com/acs" InResponseTo="_req42"><saml:Issuer>https://idp.example.com/metadata</saml:Issuer><samlp:Status><samlp:StatusCode Value="urn:oasis:names:tc:SAML:2.0:status:Success"/></samlp:Status><saml:Assertion ID="_a1" Version="2.0" IssueInstant="2026-11-30T10:00:00Z"><saml:Issuer>https://idp.example.com/metadata</saml:Issuer><ds:Signature xmlns:ds="http://www.w3.org/2000/09/xmldsig#"><ds:SignedInfo><ds:SignatureMethod Algorithm="http://www.w3.org/2001/04/xmldsig-more#rsa-sha256"/><ds:Reference URI="#_a1"><ds:Transforms><ds:Transform Algorithm="a > b"/></ds:Transforms></ds:Reference></ds:SignedInfo><ds:SignatureValue>c2ln</ds:SignatureValue><ds:KeyInfo><ds:X509Data><ds:X509Certificate>MIIB
AAAA</ds:X509Certificate></ds:X509Data></ds:KeyInfo></ds:Signature><saml:Subject><saml:NameID Format="urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress">ada@example.com</saml:NameID><saml:SubjectConfirmation Method="urn:oasis:names:tc:SAML:2.0:cm:bearer"><saml:SubjectConfirmationData NotOnOrAfter="2026-11-30T10:05:00Z" Recipient="https://sp.example.com/acs" InResponseTo="_req42"/></saml:SubjectConfirmation></saml:Subject><saml:Conditions NotBefore="2026-11-30T09:55:00Z" NotOnOrAfter="2026-11-30T10:05:00Z"><saml:AudienceRestriction><saml:Audience>https://sp.example.com/metadata</saml:Audience><saml:Audience>https://other.example.com</saml:Audience></saml:AudienceRestriction></saml:Conditions><saml:AuthnStatement AuthnInstant="2026-11-30T09:59:58Z" SessionIndex="_sess7"><saml:AuthnContext><saml:AuthnContextClassRef>urn:oasis:names:tc:SAML:2.0:ac:classes:PasswordProtectedTransport</saml:AuthnContextClassRef></saml:AuthnContext></saml:AuthnStatement><saml:AttributeStatement><saml:Attribute Name="http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress"><saml:AttributeValue>ada@example.com</saml:AttributeValue></saml:Attribute><saml:Attribute Name="urn:oid:2.5.4.42" FriendlyName="givenName"><saml:AttributeValue>Ada &amp; Co &#233;</saml:AttributeValue></saml:Attribute><saml:Attribute Name="groups"><saml:AttributeValue>admins</saml:AttributeValue><saml:AttributeValue><![CDATA[dev <core>]]></saml:AttributeValue></saml:Attribute></saml:AttributeStatement></saml:Assertion></samlp:Response>`;
  const RESPONSE_SUMMARY = {
    type: 'Response',
    id: '_resp1',
    issueInstant: '2026-11-30T10:00:00Z',
    destination: 'https://sp.example.com/acs',
    inResponseTo: '_req42',
    acsUrl: '',
    issuer: 'https://idp.example.com/metadata',
    status: 'Success',
    nameId: 'ada@example.com',
    nameIdFormat: 'emailAddress',
    notBefore: '2026-11-30T09:55:00Z',
    notOnOrAfter: '2026-11-30T10:05:00Z',
    audiences: ['https://sp.example.com/metadata', 'https://other.example.com'],
    sessionIndex: '_sess7',
    attributes: [
      { name: 'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress', friendlyName: '', values: ['ada@example.com'] },
      { name: 'urn:oid:2.5.4.42', friendlyName: 'givenName', values: ['Ada & Co é'] },
      { name: 'groups', friendlyName: '', values: ['admins', 'dev <core>'] },
    ],
    signed: ['Assertion'],
    certificate: 'MIIBAAAA',
    encrypted: false,
  };

  // Redirect binding: deflate-raw, Base64, URL-encoded; alone, as a query string, and as a whole URL.
  const fromPython = await analyse(REQUEST_DEFLATED);
  eq('redirect: inflates Python zlib output', [fromPython.xml, fromPython.binding], [REQUEST_XML, 'Redirect binding (DEFLATE + Base64)']);
  eq('redirect: formatted XML', fromPython.formatted, REQUEST_FORMATTED);
  eq('redirect: summary', fromPython.saml, {
    type: 'AuthnRequest',
    id: '_req42',
    issueInstant: '2026-11-30T09:59:00Z',
    destination: 'https://idp.example.com/sso',
    inResponseTo: '',
    acsUrl: 'https://sp.example.com/acs',
    issuer: 'https://sp.example.com/metadata',
    status: '',
    nameId: '',
    nameIdFormat: '',
    notBefore: '',
    notOnOrAfter: '',
    audiences: [],
    sessionIndex: '',
    attributes: [],
    signed: [],
    certificate: '',
    encrypted: false,
  });
  const encoded = encodeURIComponent(REQUEST_DEFLATED);
  eq('redirect: URL-encoded value', (await decodeTransport(encoded)).xml, REQUEST_XML);
  eq('redirect: double URL-encoded value', (await decodeTransport(encodeURIComponent(encoded))).xml, REQUEST_XML);
  const url = await decodeTransport(`https://idp.example.com/sso?SAMLRequest=${encoded}&RelayState=abc%2F1&SigAlg=http%3A%2F%2Fwww.w3.org%2F2001%2F04%2Fxmldsig-more%23rsa-sha256&Signature=AAAA`);
  eq('redirect: whole URL, signed in the query string', [url.xml, url.querySigned], [REQUEST_XML, true]);
  eq('redirect: unsigned URL', (await decodeTransport(`https://idp.example.com/sso?RelayState=x&SAMLRequest=${encoded}`)).querySigned, false);
  eq('redirect: node zlib output, wrapped lines', (await decodeTransport(deflateRawSync(RESPONSE_XML).toString('base64').replace(/(.{76})/g, '$1\n'))).xml, RESPONSE_XML);

  // POST binding: Base64 of the XML itself.
  const post = await analyse(Buffer.from(RESPONSE_XML).toString('base64'));
  eq('POST: XML and binding', [post.xml, post.binding, post.querySigned], [RESPONSE_XML, 'POST binding (Base64)', false]);
  eq('POST: summary', post.saml, RESPONSE_SUMMARY);
  eq('POST: form body with URL-encoded value', (await analyse(`RelayState=x&SAMLResponse=${encodeURIComponent(Buffer.from(RESPONSE_XML).toString('base64'))}`)).saml, RESPONSE_SUMMARY);
  eq('POST: URL-safe Base64 without padding', (await decodeTransport(Buffer.from(REQUEST_XML).toString('base64url'))).xml, REQUEST_XML);
  eq('plain XML passes through', [(await analyse(`  ${REQUEST_XML}\n`)).binding, (await analyse(REQUEST_XML)).formatted], ['Plain XML', REQUEST_FORMATTED]);

  // The formatter only moves whitespace: stripping the indentation gives back the tags, and a `>` inside an attribute survives.
  const formatted = formatXml(RESPONSE_XML);
  eq('format: keeps every tag verbatim', formatted.split('\n').map((l) => l.trim()).join(''), RESPONSE_XML.replace(/\n/g, ''));
  eq('format: nesting depth', formatted.split('\n').find((l) => l.includes('<saml:Audience>')), '        <saml:Audience>https://sp.example.com/metadata</saml:Audience>');
  eq('format: attribute containing >', formatted.includes('          <ds:Transform Algorithm="a > b"/>'), true);
  eq('format: is idempotent', formatXml(formatted), formatted);
  eq('parse: status with a second-level code and message', (await analyse('<p:Response xmlns:p="urn:oasis:names:tc:SAML:2.0:protocol"><p:Status><p:StatusCode Value="urn:oasis:names:tc:SAML:2.0:status:Responder"><p:StatusCode Value="urn:oasis:names:tc:SAML:2.0:status:AuthnFailed"/></p:StatusCode><p:StatusMessage>Bad password</p:StatusMessage></p:Status><EncryptedAssertion/></p:Response>')).saml, {
    ...RESPONSE_SUMMARY,
    id: '',
    issueInstant: '',
    destination: '',
    inResponseTo: '',
    issuer: '',
    status: 'Responder · AuthnFailed · Bad password',
    nameId: '',
    nameIdFormat: '',
    notBefore: '',
    notOnOrAfter: '',
    audiences: [],
    sessionIndex: '',
    attributes: [],
    signed: [],
    certificate: '',
    encrypted: true,
  });
  eq('parse: signature on the response and the assertion', (await analyse('<Response><Signature/><Assertion><Signature/></Assertion></Response>')).saml.signed, ['Response', 'Assertion']);
  await throws('parse: mismatched tags', () => parseXml('<a><b></a></b>'), /does not close/);
  await throws('parse: unclosed element', () => parseXml('<a><b></b>'), /never closed/);
  await throws('parse: cut off inside a tag', () => parseXml('<a><b attr="x'), /ends inside a tag/);
  await throws('transport: not Base64', () => decodeTransport('hello world!'), /Not valid Base64/);
  await throws('transport: Base64 of something else', () => decodeTransport(Buffer.from('just some text, not XML').toString('base64')), /neither XML nor DEFLATE/);
  await throws('transport: truncated deflate stream', () => decodeTransport(REQUEST_DEFLATED.slice(0, 120)), /neither XML nor DEFLATE/);

  const at = (iso) => Date.parse(iso);
  eq('conditions: inside the window', conditionState('2026-11-30T09:55:00Z', '2026-11-30T10:05:00Z', at('2026-11-30T10:00:00Z')), 'valid');
  eq('conditions: NotOnOrAfter is exclusive', conditionState('2026-11-30T09:55:00Z', '2026-11-30T10:05:00Z', at('2026-11-30T10:05:00Z')), 'expired');
  eq('conditions: before NotBefore', conditionState('2026-11-30T09:55:00Z', '2026-11-30T10:05:00Z', at('2026-11-30T09:54:59Z')), 'pending');
  eq('conditions: only NotOnOrAfter', conditionState('', '2026-11-30T10:05:00.123Z', at('2026-11-30T10:04:00Z')), 'valid');
  eq('conditions: absent', conditionState('', '', at('2026-11-30T10:04:00Z')), 'none');
}

/* ---- RSA and SSH keys ---------------------------------------------------- */
{
  const { sshPublicLine, sshFingerprint, fingerprintLine, opensshPrivateKey, exportPair, generatePair, keyBits } = await load('src/pages/Encode-Decode/KeyPairGenerator.tsx', 'keys', [
    'sshPublicLine',
    'sshFingerprint',
    'fingerprintLine',
    'opensshPrivateKey',
    'exportPair',
    'generatePair',
    'keyBits',
  ]);
  const subtle = globalThis.crypto.subtle;
  const RSA = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
  const ED = { name: 'Ed25519' };
  const importPair = async (pkcs8, spki, algorithm) => ({
    privateKey: await subtle.importKey('pkcs8', pemDer(pkcs8), algorithm, true, ['sign']),
    publicKey: await subtle.importKey('spki', pemDer(spki), algorithm, true, ['verify']),
  });

  // Fixed keys made by ssh-keygen. Everything expected here is ssh-keygen's own output for them:
  // the .pub line, `ssh-keygen -lf`, and the private key file byte for byte (given its checkint and comment).
  for (const k of [FX.sshRsa, FX.sshEd]) {
    const pair = await importPair(k.pkcs8, k.spki, k.type === 'RSA' ? RSA : ED);
    const material = await exportPair(pair);
    const comment = k.pub.split(' ').slice(2).join(' ').trim();
    eq(`${k.type}: public key line`, sshPublicLine(material.jwk, comment), k.pub.trim());
    eq(`${k.type}: public key line without a comment`, sshPublicLine(material.jwk, '  '), k.pub.trim().split(' ').slice(0, 2).join(' '));
    eq(`${k.type}: fingerprint`, material.fingerprint, k.fingerprint.split(' ')[1]);
    eq(`${k.type}: ssh-keygen -lf line`, fingerprintLine(material.jwk, await sshFingerprint(material.jwk), comment), k.fingerprint);
    eq(`${k.type}: OpenSSH private key file`, opensshPrivateKey(material.jwk, comment, k.checkint), k.openssh);
    eq(`${k.type}: PKCS#8 PEM`, pemBody(material.pkcs8), pemBody(k.pkcs8));
    eq(`${k.type}: SPKI PEM`, pemBody(material.spki), pemBody(k.spki));
    eq(`${k.type}: PEM lines are 64 wide and end with a newline`, [Math.max(...material.pkcs8.split('\n').map((l) => l.length)) <= 64, material.pkcs8.endsWith('-----END PRIVATE KEY-----\n')], [true, true]);
  }
  eq('no-comment fingerprint line', fingerprintLine((await exportPair(await importPair(FX.sshEd.pkcs8, FX.sshEd.spki, ED))).jwk, 'SHA256:lKeP2n84XeiD9qKCwLXXrbRuJUTFS29YzPy1dMgRcOA', ''), '256 SHA256:lKeP2n84XeiD9qKCwLXXrbRuJUTFS29YzPy1dMgRcOA no comment (ED25519)');
  eq('comment newlines cannot add a second key line', sshPublicLine((await exportPair(await importPair(FX.sshEd.pkcs8, FX.sshEd.spki, ED))).jwk, 'a\nssh-rsa AAAA').includes('\n'), false);

  // Fresh keys: node:crypto must read what the page exports, and agree on the public half.
  for (const type of ['rsa-2048', 'ed25519']) {
    const material = await exportPair(await generatePair(type));
    const priv = createPrivateKey(material.pkcs8);
    eq(`${type}: generated PKCS#8 and SPKI are one pair`, createPublicKey(priv).export({ type: 'spki', format: 'pem' }), material.spki);
    eq(`${type}: generated key size`, keyBits(material.jwk), type === 'ed25519' ? 256 : 2048);
    // The blob inside the public line is what OpenSSH hashes: check the fingerprint against node's SHA-256 of it.
    const blob = Buffer.from(sshPublicLine(material.jwk, '').split(' ')[1], 'base64');
    eq(`${type}: fingerprint is SHA-256 of the blob`, material.fingerprint, `SHA256:${createHash('sha256').update(blob).digest('base64').replace(/=+$/, '')}`);
    eq(`${type}: blob starts with its type name`, blob.subarray(4, 4 + blob.readUInt32BE(0)).toString(), type === 'ed25519' ? 'ssh-ed25519' : 'ssh-rsa');
  }
  eq('RSA 3072 modulus length', keyBits((await exportPair(await generatePair('rsa-3072'))).jwk), 3072);
}

console.log(bad ? `${bad} of ${total} checks failed` : `all ${total} checks pass`);
process.exit(bad ? 1 : 0);
