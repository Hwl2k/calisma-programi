# Deneme yaması: açılış düzeltmesinden sonra sürükleme önlemi hâlâ gerekli mi? Yalnızca sunucuda uygulanır.
p = 'Enlem/App/RootView.swift'
s = open(p).read()
a = '        .modifier(DragReleasesButtons())\n'
assert s.count(a) == 1
open(p, 'w').write(s.replace(a, ''))
